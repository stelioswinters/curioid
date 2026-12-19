# CURIOID 2.1 branch recovery and migration source index

**Last surveyed:** 19 December 2026  
**Repository:** stelioswinters/curioid  
**Active working branch:** rebuild/curioid-2.0-foundation  
**Active review:** [PR #56](https://github.com/stelioswinters/curioid/pull/56)  
**Latest verified application-code head:** `fe8a1ea8cccf7af74962d1b9748aadb2ca3d295c`  
**Exact-head CI:** push [50532632225](https://github.com/stelioswinters/curioid/actions/runs/50532632225) and PR [50532636203](https://github.com/stelioswinters/curioid/actions/runs/50532636203), both 76/76 successful with zero failures and zero skipped steps.

This is the persistent recovery map for recent migration-related work across repository branches. It records exact branch tips, source/test/document locations, whether work is already in the active candidate, and what must not be copied again.

## 1. Resume from this checkpoint

- Read this file before searching older branches or repeating migration audits.
- Fetch the live tip of rebuild/curioid-2.0-foundation and PR #56 before making changes.
- Continue on that branch. Specialist work branches are source/history references, not alternate product bases.
- Do not copy entire older files onto the active candidate. Check the per-file status and compare exact code paths first.
- Do not merge to main, deploy, change DNS/Cloudflare, or touch visitor data without explicit owner approval.
- The active PR is a candidate, not an accepted production release.

At the time this index was assembled, 86 repository branches were enumerated. The relevant recent migration branches and their file paths are recorded below. Specialist branch commit differences were checked against the active candidate, and several important files were compared by exact blob SHA. A divergent commit history alone does not prove that the implementation is missing.

### Repository safety boundary

- main currently points to 8f141263aebb0f1571b0f8c90673138dd288fad3; its tree is the canonical empty-tree SHA 4b825dc642cb6eb9a060e54bf8d69288fbee4904.
- The protected full source snapshot used for recovery and CI is commit 4fb229efa31144272f51c03135b5de3475507421.
- A separate archived pre-live-audit source branch is backup/main-before-live-audit-2026-12-08 at d3bdbf2eee3b5086c6a1f8919d343aa8d91832d2.
- Do not merge PR #56 into the empty-tree main until the production source and recovery baseline are reconciled. This task does not authorize cutover.

### Lexical storage resolver checkpoint - 19 December 2026

- Exact source head `fe8a1ea8cccf7af74962d1b9748aadb2ca3d295c` passed both exact-head workflows 76/76 with zero failures and zero skipped steps. The TypeScript lexical resolver reports **112 unresolved localStorage argument expressions across seven non-zero modules**, grouped into **82 diagnostics**. All 14 source-owner contracts remain enforced, including seven zero-count modules.
- The resolver binds supported immutable declarations through their actual TypeScript lexical symbols and ignores regex-only matches in comments/string contents. Unknown dynamic placeholders fail closed using `!CURIOID_UNVERIFIED_DYNAMIC!`.
- There are 12 source-backed bounded localStorage key families, including the finite 23-slug Doors98 settings family. Update-prompt and active-release leases are explicit non-portable exclusions restricted to source-derived normalized pathname scopes.
- Largest current residuals: `runtime/projects/projects-core.js` (43) and `runtime/projects/categories/projects-category-operating-systems.js` (17), followed by HYPNOGRAFT shell (21), Visitor Toolbox (13), site runtime (10), HYPNOGRAFT Career Suite (4) and Echonoise (4). The latest batch proved the Doors98 list helpers, C: fallback writer, icon-layout loops and shared `safeGet` cache against their complete source-bound callers.
- This is not a claim that all computed keys are resolved or migratable. OPFS, Blob/File and browser-bound handle inventories remain open. No visitor data was accessed or changed.
- All eight dynamic IndexedDB open sites are already classified; do not repeat that audit.



### Verified grouped localStorage callsite diagnostics - 19 December 2026

- Added AST-derived helper and callback-chain, argument-form, bounded callsite-expression and source-line diagnostics to `v2/scripts/verify-legacy-storage-surface.mjs`.
- On exact code head `fe8a1ea8cccf7af74962d1b9748aadb2ca3d295c`, push [50532632225](https://github.com/stelioswinters/curioid/actions/runs/50532632225) and PR [50532636203](https://github.com/stelioswinters/curioid/actions/runs/50532636203) both passed 76/76. The emitted diagnostic contains **82 groups representing 112 unresolved expressions** across seven non-zero modules. Ten Doors98 computed expressions have been source-classified through exact helper caller sets, the three-key icon-layout loops and the shared `safeGet` cache proof.
- This is a source-traceability improvement only. No localStorage keys were reclassified, rewritten or migrated. The HTML-only DUO calls remain on the conservative fallback. Next resolve only proven caller sets, starting with the 38 shared-OS/Doors98 and 47 kernel residuals; then inventory OPFS, Blob/File and browser-bound handles.
- Focused review of UMBRA specialist branch `8dbf9af9cfd4c97951fa39468f1de1b57b4de3cc` found no safe missing source fix: the active candidate already has stricter readonly `legacySources as const`, while the specialist browser change uses `amber`, which is outside the active valid theme set (`signal`, `violet`, `ice`). The specialist branch's unused import/relaxed typing and invalid test value were not transplanted. Field Notes specialist branch `2ddce9db57e5a649e5fa92684812d72df36c30b4` uses an alternate service/UI state model; the active candidate already covers explicit import/fresh choice, hidden unapproved notes, provenance, source preservation, same-owner rollback, stale/malformed-source protection and browser checks. No whole-file replacement was taken; inspect any remaining stale-state UI or mobile-only test differences as a focused follow-up rather than weakening active code.
- The branch remains a candidate PR, not an accepted production release. The main empty-tree/protected-source reconciliation, owner-supplied Virtual PC boot media, physical-device DUO testing, human review, independent security and recovery drills, and deployment authorization remain open.

## 2. Newest migration work by specialist branch

| Branch | Latest tip and date | Latest work | Active-candidate status |
|---|---|---|---|
| work/curioid-umbra-migration | 8dbf9af9cfd4c97951fa39468f1de1b57b4de3cc, 18 Dec 15:32 UTC | Correctly report partial project/preference migration outcomes. | Core owner-approved flow and partial-import reporting are present. A few source/test blob differences remain; compare focused hunks only. Do not replace the candidate file wholesale. |
| work/curioid-echonoise-migration | 4aea2544ebbeaf5073dd0fe16377e06929febd49, 18 Dec 15:31 UTC | Validate all raw records when reopening the Echonoise migration bundle; preserve a fresh-workspace escape for invalid bundles. | echonoise.ts and the static verifier are byte-identical to the candidate. The candidate browser verifier differs but already tests invalid-bundle preservation and fresh-choice reload. No application source port is required. |
| work/curioid-echonoise-current | 376923dec400de3eb6199cb9501fa33166be943e, 18 Dec 15:27 UTC | Earlier explicit approval for the eleven-key Echonoise legacy migration bundle. | Superseded by work/curioid-echonoise-migration. Use the latter as the specialist history reference. |
| work/curioid-field-notes-migration | 2ddce9db57e5a649e5fa92684812d72df36c30b4, 18 Dec 15:08 UTC | Tests verify the Field Notes profile separately from the rollback record. | Candidate has the explicit import/fresh choice, safety snapshot, read-back, stale-source, malformed-source, and fresh-start behavior. Branch source/service/test files differ, so treat this as a focused review source, not a ready-to-copy replacement. |
| work/curioid-strange-archives-migration | b819e5bed39ab254d2f4ded1e90433a813d517d5, 18 Dec 14:54 UTC | Prevent migration controls appearing on the stateless Strange Archives route; prior tests cover owner-approved import and recovery. | Fully integrated into the active candidate's ancestry. Do not repeat this migration batch. |
| work/curioid-2.1-opfs-v86 | d89687080c3c098a16a9d32228feaaa227ec1309, 15 Dec 11:43 UTC | Final v86 branch test/contract commit, following isolated guest frame, host controller, Virtual PC route and Downloads bridge commits. | Candidate already contains the newer Doors98 catalogue, V86 controller/host integration and browser tests. The branch's v2/public/doors98-v86-frame.html is an older duplicate; do not copy it over the active source. See section 4. |
| feature/espen-pro-2.1-route-20261214 | b16d5ef1510f2c6ff3432f3aa54cf4c022f43216, 14 Dec | Enforce standalone 2.1 route and legacy URL ownership. | All branch commits are behind the active candidate and integrated. No repeat port required. |
| fix/aether-layout-import-20261214 | efebce7ab5eb263517e3a06632c17b1cb1e22c19, 14 Dec 09:34 UTC | Correct standalone Aether page layout import. | v2/src/pages/apps/aether/index.astro has the exact same blob SHA on the active candidate and this branch (0804bf96e88143e5f36fd2bbd5f38524c8e74938). Already present. |

**Actions evidence:** no branch-specific GitHub Actions runs were returned when the specialist work branches were queried directly. These branch tips are useful source/history evidence, not proof that those standalone branch tips passed the complete 2.1 acceptance workflow. The active PR's exact-head Actions results are the required release evidence.

## 3. Exact locations for completed app-owned migrations

The migrations below are explicit owner-choice flows. They are not blanket browser-prefix copies. Source data remains read-only and the new destination is written only after the owner chooses import. Keep the existing original source key/database intact.

### Echonoise Studio

- App implementation: v2/src/experiences/echonoise.ts
- Standalone route: v2/src/pages/apps/echonoise/index.astro
- Static contract verifier: v2/scripts/verify-echonoise.mjs
- Chromium journey: v2/scripts/verify-echonoise-browser.mjs
- Shared transaction implementation: v2/src/lib/storage/migration-preflight.ts
- Source owner: eleven exact localStorage keys. They are imported as one bundle, not opportunistically one slot at a time.
- Acceptance covers no writes before consent, one same-owner safety/rollback record, destination read-back, all eleven original values unchanged, malformed bundle preservation, and an explicit fresh choice that remains effective after reload.
- Latest specialist commit: 4aea2544ebbeaf5073dd0fe16377e06929febd49. The current app implementation and static verifier are byte-identical to this branch. Candidate browser checks already include malformed-bundle retention and the fresh-choice bypass/reload scenario.

### Field Notes

- App adapter/UI: v2/src/experiences/field-notes.ts
- Owner service: v2/src/lib/field-notes-service.ts
- Hosted Sandbox module component: v2/src/components/SandboxFieldNotes.astro
- Standalone route: v2/src/pages/apps/field-notes/index.astro
- Static contract verifier: v2/scripts/verify-field-notes.mjs
- Chromium journey: v2/scripts/verify-field-notes-browser.mjs
- Exact legacy source: curioid-anomaly-state-v1
- Candidate tests cover consent, one owner-scoped rollback snapshot with the raw original value, import read-back, fresh start without an import receipt, malformed source, stale source after preview and the Room 00-59 discovery flow.
- The active candidate persists provenance markers (`legacy-read-only-migration-v1`, `2.1-fresh`, and backward-compatible `2.0-existing`) through ordinary saves. Before the owner chooses, the shared Field Notes API exposes no notes and discovery mode `off`.
- The specialist branch has alternate service/UI/test changes. It includes additional explicit mutation guards and different source marker/state handling. The active service is not the same blob, and its migration flow has its own recovery behavior. Compare these methods before taking any hunk: importLegacy, startFresh, setMode, file, refreshFromStore, and the migrationPending guards. Do not transplant the specialist service wholesale.

### UMBRA

- App implementation: v2/src/experiences/umbra.ts
- Standalone route: v2/src/pages/apps/umbra/index.astro
- Static verifier: v2/scripts/verify-umbra.mjs
- Chromium journey: v2/scripts/verify-umbra-browser.mjs
- Migration includes separate owner plans for the legacy project database and appearance/arcade preference keys.
- Acceptance covers explicit import/start-fresh, same-owner rollback, read-back, malformed preference preservation, inaccessible storage, stale data and partial success. If one sub-import succeeds and another fails, the UI reports exactly which owner record completed and leaves the remaining source untouched.
- verify-umbra.mjs is byte-identical on active and specialist branches. The implementation and browser verifier differ only slightly in size/content; the current candidate already contains the partial-import reporting path and a partial-preference browser journey. Review the small focused changes, not the whole file.

### Strange Archives and associated saved collections

- Shared experience implementation: v2/src/experiences/strange-archives.ts
- Static verifier: v2/scripts/verify-strange-archives.mjs
- Browser verifier: v2/scripts/verify-strange-archives-browser.mjs
- Dream Index implementation: v2/src/experiences/dream-index.ts
- Dream Index state/data: v2/src/experiences/dream-index-state.ts and v2/src/experiences/dream-index-data.ts
- Dream Index verifiers: v2/scripts/verify-dream-index.mjs and v2/scripts/verify-dream-index-browser.mjs
- Museum of Almost Real Things implementation: v2/src/experiences/museum-almost.ts
- Museum verifiers: v2/scripts/verify-museum-almost.mjs and v2/scripts/verify-museum-almost-browser.mjs
- Owner namespaces for the three Strange Archives collections remain separate: Atlas of Unclaimed Names (curioid-atlas-claims-v1), The Office of Missing Minutes (curioid-missing-minutes), and The Registry of Unreturned Doors (curioid-unreturned-doors).
- Dream Index v3/v2 fallback and Museum favorites also have explicit owner choices, bounded transforms, source preservation, same-owner rollback and stale/malformed recovery.
- The latest work/curioid-strange-archives-migration tip is fully in the active candidate's history. Do not repeat or transplant this batch.

### Other finished owner migrations

- Borrowed Gravity: v2/src/experiences/borrowed-gravity.ts; shared contract checks are in v2/scripts/verify-storage.mjs and related game browser acceptance. Exact source key: curioid-borrowed-gravity-best.
- The Room Remembers: v2/src/experiences/room-remembers.ts; exact source key: curioid-room-remembers-best.
- One-Button Ritual: v2/src/experiences/one-button-ritual.ts; exact source key: curioid-ritual-best-chain-v4.
- Moth Census: v2/src/experiences/moth-census.ts and v2/scripts/verify-moth-census.mjs; explicit approved best-score import/fresh path with rollback and preserved source.
- Common engine/contract: v2/src/lib/storage/migration-preflight.ts, v2/src/lib/storage/app-storage.ts, v2/src/lib/storage/legacy-readers.ts, v2/scripts/verify-storage.mjs, v2/scripts/verify-legacy-storage-surface.mjs.

## 4. Doors98 and Virtual PC

The active branch's Doors98 work is much newer than the specialist branch's old page/data snapshots. Do not replace its current 332 KB route, owner integration or 186-entry catalogue with older specialist files.

### Active candidate locations

- Root legacy guest-frame source: doors98-v86-frame.html
- Build copy step: v2/scripts/build-doors98.mjs
  - Reads the root frame source.
  - Copies it to v2/public/doors98-v86-frame.html during build.
- Runtime route reference: v2/src/pages/apps/doors98/index.astro (virtualPcFrameSrc points to /curioid/doors98-v86-frame.html).
- Host/controller: v2/src/experiences/doors98-v86.ts
- Doors98 integration: v2/src/experiences/doors98.ts
- Program catalogue: v2/src/data/doors98-programs.json (186 native program entries).
- Contract and policy tests: v2/scripts/verify-doors98.mjs
- Browser acceptance: v2/scripts/verify-doors98-browser.mjs
- Related storage bridge: v2/src/lib/storage/downloads-bridge.ts

The root guest frame is the authoritative current source. The build script copies it into the public build output. The alternate v2/public/doors98-v86-frame.html in work/curioid-2.1-opfs-v86 is an older duplicate, not the source of truth. The active root frame includes its own stylesheet integrity reference. Do not replace the root frame or generated public copy with the older specialist duplicate.

### What the v86 specialist branch contributed

work/curioid-2.1-opfs-v86 tip d89687080c3c098a16a9d32228feaaa227ec1309 contains this earlier commit chain:
- b3f05d961c08355edd4191ba7ec79fb1832b934e: opaque-origin guest frame.
- c7bc6a68241a58d033d55d02b174702b65be809c: secure v86 host/controller.
- aff1e8adfaf76aae484444952b53e46220963c61: native isolated Virtual PC interface.
- 31f5fad5829b60395c249c6aa607d4ed450642ec: Downloads bridge exposure.
- 07caf8d844fed931613ef39b858d7eadfd40f823: mount Virtual PC and route desktop navigation.
- dbf9353e883eb8d981da8cb135893be3678100e3: mark Virtual PC native in the 2.1 catalogue.
- d89687080c3c098a16a9d32228feaaa227ec1309: verify native v86 sandbox migration contracts.

The active candidate has since evolved the controller, page, catalogue, verifier and build flow. The correct guest frame source remains the root file above. The real-engine boot is still an external acceptance gate: use an owner-supplied lawful compatible v86 engine/WASM pair, BIOS/VGA BIOS and guest media on supported devices. Synthetic browser checks are not proof of a real guest OS boot.

## 5. Espen Pro and Aether

### Espen Pro

- Route: v2/src/pages/apps/espen-pro/index.astro
- App implementation: v2/src/experiences/espen-pro.ts
- Project persistence/owner module: v2/src/experiences/espen-pro-project.ts
- Project contract verifier: v2/scripts/verify-espen-pro-project.mjs
- Project browser verifier: v2/scripts/verify-espen-pro-project-browser.mjs
- Editor browser verifier: v2/scripts/verify-espen-pro-editor-browser.mjs
- Migration and original-source notes: v2/docs/migration/espen-pro-migration.md
- Specialist branch: feature/espen-pro-2.1-route-20261214. Its 2.1 route/legacy URL ownership work is already in the active candidate; do not recreate it.
- Remaining gate is physical capture/camera/codec/export parity on supported real browsers/devices, not another speculative code sweep.

### Aether

- Standalone route/layout: v2/src/pages/apps/aether/index.astro
- Current page source blob is identical to fix/aether-layout-import-20261214. No code transfer is required.
- The Aether/OPFS recovery and attachment work is in the active candidate's main storage/build/test locations; see the storage inventory and completion status. Do not reopen the layout branch as unfinished.

## 5.3. Additional completed 2.1 app ports and exact locations

- Food Foundry: `v2/src/experiences/food-foundry-core.ts`, `food-foundry-discovery.ts`, `food-foundry-module.ts`, `food-foundry-expedition-engine.js`; data `v2/src/data/food-foundry-ingredients.json` and `food-foundry-recipes.json`; route `v2/src/pages/apps/food-foundry/index.astro`; build `v2/scripts/build-food-foundry.mjs`; checks `verify-food-foundry.mjs` and `verify-food-foundry-browser.mjs`. Earlier root sources: `runtime/projects/os/projects-os-food-foundry.js` and `projects-os-food-foundry-expedition-engine.js`.
- DUO: legacy root `duo.html`, `apps/duo/`; active route `v2/src/pages/apps/duo/index.astro`, Side Room `v2/src/experiences/duo-side-room.ts`; checks `v2/scripts/verify-duo.mjs`, `verify-duo-browser.mjs`, `verify-duo-peer-network.mjs`, `verify-duo-side-room.mjs`, `verify-duo-side-room-browser.mjs`. 78 games.
- Aether: active route `v2/src/pages/apps/aether/index.astro`, adapter `v2/src/scripts/aether-page.js`, storage `v2/src/lib/storage/opfs-assets.ts`; build `v2/scripts/build-aether.mjs`, checks `verify-aether.mjs`, `verify-aether-browser.mjs`. Legacy source `runtime/projects/os/projects-os-aether.js`.
- Face Machine: `v2/src/experiences/face-machine.ts`, `face-machine-engine.js`, `face-machine-engine.d.ts`, route `v2/src/pages/apps/face-machine/index.astro`, build `v2/scripts/build-face-machine.mjs`, checks `verify-face-machine.mjs`, `verify-face-machine-browser.mjs`.
- KINETA: `v2/src/experiences/kineta-hyperion.ts`, `kineta-hyperion-engine.js`, route `v2/src/pages/apps/kineta-hyperion/index.astro`, build and checks `v2/scripts/build-kineta-hyperion.mjs`, `verify-kineta-hyperion.mjs`, `verify-kineta-hyperion-browser.mjs`.
- Weather Studio: `v2/src/experiences/weather-studio.ts`, route `v2/src/pages/apps/weather-studio/index.astro`, checks `v2/scripts/verify-weather-studio.mjs`, `verify-weather-studio-browser.mjs`.
- Curioids: route `v2/src/pages/apps/curioids/index.astro`, adapter `v2/src/scripts/curioids-page.ts`, build `v2/scripts/build-curioids.mjs`, checks `verify-curioids.mjs`, `verify-curioids-browser.mjs`.

### Earlier root branches and current 2.1 landing paths

- `feat/umbra-standalone-lazy-20261209` (`6c5cbffc43b9240117090cd0ae812ef91516d881`) root source `runtime/projects/os/projects-os-umbra.js`; active landing: `v2/src/experiences/umbra.ts`, `v2/src/pages/apps/umbra/index.astro`, and `v2/scripts/verify-umbra.mjs` / `verify-umbra-browser.mjs`.
- `feat/food-foundry-expedition-home-20261209` (`c5694c8e62528af3c02e9594d1a0cf9d1b396570`) is the earlier root Food Foundry line; use the v2 paths above, not whole root files.
- `feature/duo-toybox-refresh-v0.1.614` (`f603bad2735bdc421e5e3a573d5f59aeca186757`) is the earlier root DUO line; use `v2/src/pages/apps/duo/index.astro` and the v2 tests above.
- `fix/doors98-native-os-portal-20261208` (`a8734ee1cc10a4b92d08d955ca6bd2206ce6b2db`), `fix/doors98-layering-chambers-smoke-v0.1.614` (`08a67d45c8f6f9c1695a584209bec1141228ce68`) and `fix/final-audit-v0.1.622` (`d20f7305972ff26100b237c70293bf4bafee7a42`) are earlier root Doors98 tracks. Active paths: `v2/src/experiences/doors98.ts`, `doors98-v86.ts`, route `v2/src/pages/apps/doors98/index.astro`, browser check `v2/scripts/verify-doors98-browser.mjs`.
- `fix/echonoise-healthcheck-source-audit-20261210` (`0ff80f130d161faf22581bb3b13cd4917213260e`) maps to `v2/src/experiences/echonoise.ts`, `v2/scripts/verify-echonoise.mjs` and `verify-echonoise-browser.mjs`.
- `performance/extract-aether-binder-2026-11-30` (`9f123464f1b793af261a6d08d301835ac8651530`) maps to `v2/src/pages/apps/aether/index.astro`, `v2/src/scripts/aether-page.js` and `v2/scripts/verify-aether-browser.mjs`.
- `perf-organic-mobile-layout` (`cf149316aa075e68733ac6aa3b40400ea593a0ec`) is an older root responsive branch; use current v2 route/browser suites, not root category bundles.
- `audit/curioid-e2e-and-ai-kernel` and `audit/end-to-end-kernel-hardening-v1.424` are earlier root AI-kernel/security history, not missing 2.1 app ports.

These are source-location pointers, not claims that physical-device or external-service gates are complete.

## 6. Other recovery and historical branches

These branches are useful for historical recovery, not as the current 2.1 implementation base:

- backup/main-before-live-audit-2026-12-08 (d3bdbf2eee3b5086c6a1f8919d343aa8d91832d2): full root-site source snapshot and older assets. Recovery source only.
- archive/curioid-complete-2026-12-08 (6373409e0e4bf73a4e9078840776e1f676202da0): archival workflow at .github/workflows/archive-repository-complete.yml. Historical archive restoration, not a new app migration.
- integration/curioid-final-2026-12-08 (c512c369c3a2fea969e70a49593e8b55177a954e): old root release-verification workflow at .github/workflows/verify-curioid-release.yml.
- fix/final-audit-v0.1.622 (d20f7305972ff26100b237c70293bf4bafee7a42): older Doors98/legacy-release browser repair.
- fix/echonoise-healthcheck-source-audit-20261210 (0ff80f130d161faf22581bb3b13cd4917213260e): historical source/health-check audit.
- Older fix/*, release/*, autonomous/*, integrate/*, and pre-2.1 work/* branches predate the current 2.1 migration candidate. Use only if an exact missing path/commit is demonstrated.

## 7. Current storage inventory findings

- Legacy source audit scans 90 protected legacy source files.
- **189 distinct observed localStorage keys**, **199 observed key uses**, **186 exact allowlisted keys**, 12 bounded dynamic localStorage key families and 12 legacy IndexedDB descriptors are recorded. The TypeScript lexical resolver leaves **112 unresolved argument expressions** across seven non-zero modules in **82 groups**. All eight dynamic IndexedDB open sites are source-classified; do not repeat that audit.
- On the current session's corrected audit, all 8 dynamic IndexedDB open sites were classified by their actual guard/caller and unresolvedIndexedDbOpenArguments reached 0:
  - HYPNOGRAFT workspace opener: 1.
  - Temporary Health Check probes: 4.
  - Full-system backup loop constrained by OS_BACKUP_DATABASES: 2.
  - Read-only inventory constrained by CURIOID_STORAGE_DATABASES: 1.
- The 2 HYPNOGRAFT descriptors without a static direct opener are intentionally present because HYPNOGRAFT database names are passed through its guarded generic opener.
- v2 storage-owner audit is a separate gate. It scanned 172 source files, identified six direct storage-owner files, and reported zero unclassified direct accesses and zero unobserved owner APIs.
- The central backup covers curioid-v2-storage-v1 and curioid-v2-assets. Image Lab uses a separate owner-scoped SHA-256 verified Blob archive; Downloads folder handles/permissions require reconnect. Sound Garden's save remains app-owned; Doors98 legacy best-score keys remain read-only until explicit per-game choices.
- HYPNOGRAFT's generic raw database opener is now allowlisted to only hypnograft.workspace and dreamforger.workspace, rejecting unlisted names before IndexedDB.open.

Relevant source and acceptance files:
- v2/scripts/verify-legacy-storage-surface.mjs
- v2/scripts/verify-v2-storage-owners.mjs
- v2/scripts/verify-storage.mjs
- v2/src/lib/storage/legacy-readers.ts
- v2/src/lib/storage/migration-preflight.ts
- v2/docs/migration/legacy-storage-inventory.md

Do not turn this read inventory into automatic migration. Keep user-owned migration explicit, bounded, owner-scoped, read-back verified, source-preserving and recoverable. Filesystem handles, permission grants, publisher trust, session secrets and operational locks are not portable user records.

## 8. CI and acceptance checkpoints

- Latest fully verified application-code head: `2015049255aa462b2756639bc142b0d5c087c796`.
- Exact-head push workflow [50485734208](https://github.com/stelioswinters/curioid/actions/runs/50485734208) and PR workflow [50485730401](https://github.com/stelioswinters/curioid/actions/runs/50485730401) both completed 76/76 steps with zero failures on the same SHA.
- The prior Field Notes provenance checkpoint `b18d8972183faba8d8ce8a36b374635f5672f99f` also passed both full workflows. The latest head adds the stricter pending-choice privacy rule: the shared API returns no notes and mode `off` until owner consent.
- The green matrix includes source-owner and legacy storage contracts, Astro type-check/build, all imported games, Doors98/Sandbox, owner-specific migrations, Field Notes/Strange Archives accessibility, IndexedDB/OPFS recovery and restart, DUO continuity, app browser journeys and four-viewport responsive capture.
- The exact-head workflows verify application source at the recorded SHA. Any later documentation-only commit must receive its own exact-head workflow results before the whole branch tip can be called green.

## 9. Remaining genuine 100% gates

The branch audit is not proof of production readiness. Still required:
1. Complete both exact-head push and PR workflows on one final SHA, including source contracts, TypeScript/Astro build, all Chromium/phone journeys, IndexedDB/OPFS and restore/restart tests, accessibility gates, combined release assembly and visual artifacts.
2. Finish targeted review of Field Notes and UMBRA specialist branch deltas; port only demonstrated missing test/behavior improvements with focused hunks.
3. Finish the full owner-by-owner migration map for all supported localStorage, IndexedDB, OPFS, Blob/File values and browser-bound handles. No blanket visitor-data migration.
4. Real Virtual PC guest boot using owner-supplied licensed engine/firmware/guest media and supported devices.
5. DUO invite/game/reconnect on two physical devices and adverse networks.
6. Human review of accessibility, real devices, game balance/progression, Espen Pro capture/codec parity and product quality.
7. Independent security review and populated backup/restore/interrupted-restore/rollback drills.
8. Reconcile production hosting source with the protected recovery source; create reproducible final release/source ZIP with checksum.
9. Obtain explicit owner authorization before merge/deploy. Verify live site, routes, headers, assets, worker/cache/offline and critical journeys after an authorized cutover.

No single overall completion percentage is claimed by this branch index. Route/catalogue counts and green CI do not replace the remaining manual, hardware, security, production-reconciliation and authorization gates.

## Appendix A. Complete repository branch census

Captured from GitHub on 19 December 2026. Each row is the branch tip SHA observed during this audit. These are source references, not release approvals. The migration-specific findings and active 2.1 landing paths are described above. A documentation-only commit advances the active branch after this snapshot; always fetch its live tip before resuming.

| Branch | Tip SHA |
|---|---|
| `archive/curioid-complete-2026-12-08` | `6373409e0e4bf73a4e9078840776e1f676202da0` |
| `audit/curioid-e2e-and-ai-kernel` | `c5bbc198a409328e38febdc7ab643a31aa4f9285` |
| `audit/end-to-end-kernel-hardening-v1.424` | `ee883d6120c34f440b48a35365b690429bd0d9e8` |
| `audit/live-v0.1.620-reconciliation` | `63c42daa1c59e815a4544d03e22c6ed6a6917dcb` |
| `audit/site-layout-diagnostics-20261207` | `66623aeeb2a33ad848728f69b8bb03ab43580d96` |
| `audit-v0.1.601-ci-metric-reconciliation` | `f340cdb5350b76eee55d87c0f4be3ea6f7fd963b` |
| `audit-v0.1.601-duo-runtime-qa` | `bd3b34e144cdf69d0af5c1e4d269883a5c7505a8` |
| `audit-v0.1.601-hash-report` | `a69d839e8047bb1d1df4db7ea4bb1ac24a919225` |
| `autonomous/community-chat-and-hosting-hardening` | `73a3a3d915ca854c3d7e8a00b7a40136a7381751` |
| `autonomous/community-chat-offline-state` | `af1b95ec1e2ca4dc2a28dbb0ca2d976fae048e20` |
| `autonomous/release-v1.419-toolbox-20261129` | `847e79bff72a617ffbbbb8790a87691593250499` |
| `backup/main-before-live-audit-2026-12-08` | `d3bdbf2eee3b5086c6a1f8919d343aa8d91832d2` |
| `backup/pages-v0.1.592-before-v0.1.593` | `76d5b5190a39fe976e2a1dc2551769005a0ea55d` |
| `chore/actions-node24-refresh-2026-11-30` | `d3c496b5bf1614d37dc4669a2c7beacb1dc1d7de` |
| `ci/ai-inference-node24-2026-11-30` | `70297abded2ada6cae5c22c5df571cca60c24ec7` |
| `curioid-v1.356-cleanup` | `6cbe9553cd30c959483996636cc100993e4ad168` |
| `curioid-v1.356-package` | `ab21d575f238d452aaf017556239dc6134d51439` |
| `diagnose/word-game-mount-failure` | `6261ace34d6362de3ffb33239d1b30eff7ee3093` |
| `docs/cloudflare-delivery-runbook-refresh-2026-12-07` | `baf4b2d3d9f1effcde259c337304b27fd53d0319` |
| `docs/final-roadmap-sync-offline-qemu-2026-11-30` | `5bfb579765a72b7ca1085ae5a75155829cdff9eb` |
| `docs/handover-deployment-audit-2026-12-08` | `97d96b34eddade5a9124b1a1424012b06861525e` |
| `docs/handover-pr45-a11y-batch-2026-12-08` | `47e365d221d90d06ee32e69cd2aaf4bc3fcb6259` |
| `docs/recovery-handover-2026-12-07` | `25ba02cba2552a587c7cce8fa27bb1a462cf2958` |
| `docs/roadmap-sync-native-smoke-2026-11-30` | `da474156ca05bc234d97eb7ae88a750a519884ce` |
| `dreamforger/linux-flatpak-foundation` | `93248694ab9eb453fad47bd23bf157677a3ab264` |
| `dreamforger/native-os-foundation-architecture` | `5417fef180ab7d7ee3c1b572856db83917fbcc08` |
| `dreamforger/qemu-evaluation-disk-2026-11-30` | `a4a359d77e300215ebdf4d545f749e09701e1fb4` |
| `dreamforger/qml-startup-smoke-2026-11-30` | `0b52d7179e8dc0f5af76c1a1ed8ae65cfbb66ec6` |
| `feat/dreamforger-uefi-boot-smoke` | `2c1b89234a5b71c1297565cf9dfc7bf9c1cb635d` |
| `feat/food-foundry-expedition-home-20261209` | `c5694c8e62528af3c02e9594d1a0cf9d1b396570` |
| `feat/umbra-standalone-lazy-20261209` | `6c5cbffc43b9240117090cd0ae812ef91516d881` |
| `feature/dreamforger-hybrid-desktop-files-v1408` | `6715ec61d8b386b0fbff4df738f14b463209b942` |
| `feature/duo-toybox-refresh-v0.1.614` | `f603bad2735bdc421e5e3a573d5f59aeca186757` |
| `feature/espen-pro-2.1-route-20261214` | `b16d5ef1510f2c6ff3432f3aa54cf4c022f43216` |
| `fix/aether-layout-import-20261214` | `efebce7ab5eb263517e3a06632c17b1cb1e22c19` |
| `fix/curioid-v0.1.602-os-launches` | `180f72133cfc56c146b171bd390549859908305c` |
| `fix/doors98-layering-chambers-smoke-v0.1.614` | `08a67d45c8f6f9c1695a584209bec1141228ce68` |
| `fix/doors98-native-os-portal-20261208` | `a8734ee1cc10a4b92d08d955ca6bd2206ce6b2db` |
| `fix/doors98-popup-startup-v0.1.613` | `29b12774892ad12ecc1dbbf5a5000b6f7d1f4615` |
| `fix/dots-boxes-browser-turn-order` | `4263e9797d0bf02c070c3c7be4e38e3b291f39e6` |
| `fix/duo-board-game-quality-v0.1.612` | `b7529be82654573fceeac11139cb08749e8cf4f6` |
| `fix/duo-breakthrough-nim-tictactoe-v0.1.611` | `48b138e8a2c299229c474fa0630ec918f257084b` |
| `fix/duo-district-reflow-v0.1.606` | `c11c0736a23d13512824480f5cd40f8812c94f2b` |
| `fix/duo-dots-boxes-responsive-v0.1.608` | `b8a952e09b8807ad6674b55611e03f2fa3597ab1` |
| `fix/duo-gomoku-mobile-v0.1.607` | `43af5147cbc59da617fdd0b62adb96c3f9582343` |
| `fix/duo-peer-identity-v0617` | `49ce69fca17fe2aaa4b2d4233eeff87d7f84d196` |
| `fix/duo-release-blockers-v0615` | `7f979f9a41b9fe13826eecf2066f46f6d07b1d6f` |
| `fix/duo-wall-race-guidance-v0.1.609` | `040300f53f1c0c36a7fb85d0df8a020da4479657` |
| `fix/echonoise-healthcheck-source-audit-20261210` | `0ff80f130d161faf22581bb3b13cd4917213260e` |
| `fix/echonoise-mobile-sequencer-audit-2026-11-30` | `082f6e1657fa39c9d10b95ec7972587ebacd6c0f` |
| `fix/embedded-fit-cleanup-v0.1.607` | `bf8746b8e1670d582f16a22dabb6e13d907cfad4` |
| `fix/final-audit-v0.1.622` | `d20f7305972ff26100b237c70293bf4bafee7a42` |
| `fix/healthcheck-hardening-v0616` | `82f03b0a27d341c58be98e95b26567c811a7c8cd` |
| `fix/hidden-file-picker-names-2026-11-30` | `0a499eb1e75949ad037c85e937dd7105ca145dc2` |
| `fix/release-parity-and-shell-cache` | `d0bc47fe57b72c5d76d1e4b30eb8cd095f377f56` |
| `fix/release-v0.1.601-controls-and-duo` | `6b100157285a7a7ec04d20dbf1bff1c289c8c73b` |
| `fix/v0.1.593-ui-repair` | `aec038724e40ae8df84a3a3c5e219017a39c5ca6` |
| `fix/v0.1.598-duo-version-sync` | `470aa6b878cf38cc29b75ada4dfa1a96ab18d998` |
| `hotfix/curioid-v0.1.602` | `41ead646fc650123ea22fa6b269ae339e7806d30` |
| `integrate/v1.411-native-foundation` | `741eab36698ca39444daf4df2dc0ecded9e3307e` |
| `integration/curioid-final-2026-12-08` | `c512c369c3a2fea969e70a49593e8b55177a954e` |
| `main` | `8f141263aebb0f1571b0f8c90673138dd288fad3` |
| `maintenance/v0.1.592-release-verifier` | `bf3760d00e20e3bb3eb0c45784c7f75050e4e156` |
| `perf-organic-mobile-layout` | `cf149316aa075e68733ac6aa3b40400ea593a0ec` |
| `performance/extract-aether-binder-2026-11-30` | `9f123464f1b793af261a6d08d301835ac8651530` |
| `performance/idle-load-optional-features-v1.422` | `1f544ec00374a4db4be2c6f39dfe8b9ff904a445` |
| `performance/os-food-foundry-module-v1.423` | `540890ee64923387449965b3a8ddf669eb1e67e3` |
| `qa/os-binder-lifecycle-v1.423` | `fca28b8c4d953b4d9f86b274195590b5a7840adb` |
| `qol/toolbox-mobile-accessibility-v1.423` | `2fbad256658d2debd0c3a09ba58e234c5029757b` |
| `rebuild/curioid-2.0-foundation` | `fe8a1ea8cccf7af74962d1b9748aadb2ca3d295c` |
| `release/curioid-v0.1.592` | `f340cdb5350b76eee55d87c0f4be3ea6f7fd963b` |
| `release/curioid-v0.1.593-asset-recovery` | `7f3531a47f01beac6490209bc66e6c5f108395ac` |
| `release/v1.345` | `84f306faf19ad0b62a524d58b54cd9e1d0acf63c` |
| `release/v1.407-dreamforger-identity-webgpu` | `8f54d29c8a2c52ece51623f7c7b3878b1759ad08` |
| `roadmap/production-dreamforger-hub` | `2cf5b0fd37373f23c7044fd39a08ad5590c39986` |
| `roadmap/v1.425-email-message-desk` | `bf5b8d47a3a8564e53f7970850b9d501de4b0adb` |
| `wip/health-check-contract-sri-v0-1-597` | `0c3b1664271bac45bf4b9363f221360f4fe1e9e3` |
| `wip/property-rush-v0.1.598` | `0e97a14077ec457666eeb9231f9bc2e84d3bf678` |
| `wip/release-v0-1-597-featured-offline-recovery` | `17d5e2c1613baf4a9d13a181eb5d5fa091f1fd2b` |
| `work/curioid-2.1-opfs-v86` | `d89687080c3c098a16a9d32228feaaa227ec1309` |
| `work/curioid-echonoise-current` | `376923dec400de3eb6199cb9501fa33166be943e` |
| `work/curioid-echonoise-migration` | `4aea2544ebbeaf5073dd0fe16377e06929febd49` |
| `work/curioid-field-notes-migration` | `2ddce9db57e5a649e5fa92684812d72df36c30b4` |
| `work/curioid-strange-archives-migration` | `b819e5bed39ab254d2f4ded1e90433a813d517d5` |
| `work/curioid-umbra-migration` | `8dbf9af9cfd4c97951fa39468f1de1b57b4de3cc` |
| `work/toolbox-responsive-refresh-20261129` | `9bf9219dbe80460189f5c772ba2071887378ead1` |