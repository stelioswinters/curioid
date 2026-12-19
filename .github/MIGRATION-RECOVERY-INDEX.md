# CURIOID 2.1 branch recovery and migration source index

**Last surveyed:** 19 December 2026  
**Repository:** stelioswinters/curioid  
**Active working branch:** rebuild/curioid-2.0-foundation  
**Active review:** [PR #56](https://github.com/stelioswinters/curioid/pull/56)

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
- Program catalogue: v2/src/data/doors98-programs.json (186 programs, 15 groups).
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
- 69 distinct observed localStorage keys, 11 bounded dynamic localStorage key families, and 12 legacy IndexedDB descriptors are recorded.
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

- Last previously verified full candidate checkpoint before the current storage-hardening work: 666d83583e88be6f6664baac352c5308a0a7b4bd. Both exact-head workflows passed 76/76:
  - push: [50476679209](https://github.com/stelioswinters/curioid/actions/runs/50476679209)
  - PR: [50476683390](https://github.com/stelioswinters/curioid/actions/runs/50476683390)
- This session's storage inventory audit passed on a later build attempt: zero unresolved dynamic IndexedDB opens, with all eight dynamic open sites classified. Its full workflow was subsequently stopped at HYPNOGRAFT release integrity while the SRI/offline digests were being refreshed.
- Latest run SHA and run IDs must be re-read from Actions before treating this section as complete. Do not cite a workflow for an earlier SHA as acceptance of a later branch tip.
- The latest branch tip at index-writing time was 8dbad0b88db6cad5950d9c034fd7b070b2f19a87; its push and PR workflows were still running. The indexeddb offline SHA pin was the immediate release-gate fix being verified.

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
