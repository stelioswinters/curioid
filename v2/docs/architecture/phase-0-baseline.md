# CURIOID 2.0 recovery and foundation checkpoint

**Recovery date:** 11 December 2026 (Europe/Athens)  
**Repository:** `stelioswinters/curioid`  
**Protected production branch:** `main`  
**Rebuild branch:** `rebuild/curioid-2.0-foundation`


> **Historical baseline:** This 11 December checkpoint is retained for recovery provenance. Its branch heads, main SHA, pull-request state and acceptance counts are not current. On 17 December 2026, PR #56 is open and rebuild branch code head `4e84abb4` passed both exact-head workflows 76/76. Current `main` is `8f141263` with the canonical empty-tree SHA `4b825dc6`; do not merge the rebuild into it without a separately verified recovery/source reconciliation. The current checklist is [`../COMPLETION-STATUS.md`](../COMPLETION-STATUS.md).

## GitHub source of truth

- Default branch is `main` at `4fb229efa31144272f51c03135b5de3475507421`.
- That commit follows `208128b117f2610ba7dd0ae2955839ae1944a44f` and carries the repository root website marker v0.1.625.
- The current `main` Pages build for that exact SHA completed successfully in Actions run `48730924341`. This verifies the root Pages deployment workflow, not the new 2.0 project.
- Repository queries returned no open pull requests. PR #55 is historical and was closed without merge. It is not the vehicle for CURIOID 2.0.
- The repository contains many historical branches. The isolated rebuild branch was created from the recovered `main` head. No production ref, historic branch, tag or PR was deleted or moved.
- Tags and all historical Actions runs were not completely enumerated. This is a release-readiness audit item, not a blocker to the isolated foundation.

## Recovered source archive

- Archive: `CURIOID-v0.1.628-FINAL-GITHUB-SOURCE.zip`.
- Verified SHA-256: `1e4297373c0581fa62acb50f531bdd6de824297e12597b0da8439a69c0ee8fb3`.
- The matching Library sidecar contains the same digest, and `unzip -t` reports no errors. The archive has 135 entries.
- The archive includes Espen Pro, THROAT by Goaty, the Echonoise pronunciation resource, project inventory, release checks, a handover, security notes and GitHub workflows.
- The 0.1.628 REVIVAL audit mistakenly labels the 0.1.627 sidecar digest (`14ce481a...`) as the 0.1.628 archive digest. The actual 0.1.628 sidecar and locally computed digest both match `1e429737...`. Keep this as an audit documentation defect, not as the archive's checksum.
- The v0.1.628 candidate was prepared locally from the recovered v0.1.627 source basis. It was not pushed, merged or deployed. Its handover records 113/113 Node tests, a 91-file JavaScript syntax pass and 730/730 static checks, while exact-head Actions/Playwright acceptance and physical-device tests were not completed for that candidate.
- The latest GitHub default-branch source remains v0.1.625. The v0.1.628 ZIP is a later recovered candidate, not an accepted production release. No later complete source ZIP was surfaced by the Library recovery search.

## Reconciled inventory and taxonomy

The inventory was regenerated directly from `runtime/site-runtime-current.js` in the verified v0.1.628 archive. It has 49 unique primary IDs and 15 nested workspace-mode IDs with verified parents.

| CURIOID 2.0 category | Primary experiences |
|---|---:|
| Stories | 5 |
| Web Experiments | 7 |
| Games | 11 |
| Digital Art | 12 |
| Listen | 4 |
| Creative Workspaces | 10 |
| **Total** | **49** |

- All 49 primary IDs are retained. The 15 nested mode IDs are represented in a separate registry and are never counted as additional primary apps.
- The four parent studios Color Lab, Composition Studio, Image Lab and Vector Workshop are primarily Digital Art and cross-listed in Creative Workspaces. Chroma Loom is primarily Digital Art and cross-listed in Games. Espen Pro is primarily Creative Workspaces and cross-listed in Digital Art. Pendulum Choir is primarily Web Experiments and cross-listed in Listen.
- Doors98 is the only full desktop host. Sandbox remains its hosted builder. THROAT shares the Echonoise pronunciation resource by reference and does not become a duplicate lexicon owner.
- Source categories such as Digital Worlds, Music & Audio and Creative Tools remain in the legacy source. The six new categories are discovery metadata, not permission to change IDs, routes or storage owners.
- The full primary ID list, nested parent map, source category membership, new categories, cross-lists, route exceptions and checksums are recorded in `docs/app-inventory/source-reconciliation.json` and the JSON files under `src/data/`.

## Legacy route preservation

- Standard primary experiences continue to use the verified `#curioid=<stable-id>` route.
- Espen Pro and THROAT retain `espen-pro.html` and `throat-lab.html` respectively.
- D4RK L00P3R retains `music-audio-apps.html`.
- GLITCHYARD and VANTA DECK both open `applications-tools-apps.html`, but their original bootstrap reads the hash to choose the exact embedded panel. The 2.0 launch bridge preserves `#devtoys` and `#vanta-deck` respectively.
- Nested modes keep their exact IDs and open the mode within their parent studio. No user storage is copied or changed in this foundation.

## Visual preservation reference

- The exact v0.1.628 homepage source is identified by SHA-256 `4f5b6c3417d4cbf727e466179c3b735d5a79688edc6d617c4347373394d39f13`.
- Recovered source styling uses a near-black canvas (`#101014`), acid-lime emphasis (`#d6ff69`), the CURIOID eye mark, compact sidebar/topbar, expressive typographic hero, monospaced micro-labels and framed project previews.
- The original page sequence is recorded in `docs/architecture/visual-baseline.md`. The 2.0 homepage retains the featured section, intent discovery, time picks, connected workshops, five story worlds, catalogue and original personal-tool entry points.
- The local container Chromium capture attempt was blocked by the environment policy (`ERR_BLOCKED_BY_ADMINISTRATOR`) for both localhost and file URLs. No local screenshots were produced there.
- A reproducible CI browser path now checks out protected `main` at exact commit `4fb229efa31144272f51c03135b5de3475507421`, serves that read-only snapshot under `/curioid/`, and captures it beside the exact 2.0 preview. The main snapshot reports release `v0.1.625`, matching the current repository root marker. The fuller v0.1.628 archive remains a separate recovered content reference.
- The custom-domain probe still returns HTTP 403 to the GitHub runner. It is recorded separately and is not substituted for the source snapshot.
- Paired source/preview screenshot captures and geometry metrics passed in exact-head Actions run `48783337484` on commit `462396ce142c497021dfabc31b82ea162d4812c0`. Artifact ID `16520593899` contains the eight full-page screenshots and `summary.json`; it expires on 12 December 2026 at 12:32 UTC. Automated capture and interaction checks passed. Human image review and pixel-level comparison remain outstanding.

## Foundation implemented in the rebuild workspace

- Static Astro shell configured for `/curioid/` and static hosting.
- Responsive original-style homepage with eye brand, sidebar collections, search, intent choices, time picks, creative workshops, story spotlight, category catalogue and legacy personal-tool links.
- Eight featured cards in two fixed groups of four. Arrows advance by four. Desktop/laptop show four cards per turn, tablet shows two and phone one, with native horizontal swipe within the same four-item group. There is no autoplay.
- The source-measured visual alignment pass restores the 326px desktop sidebar and compresses the hero to the same approximate vertical scale as protected `main`. At 1440px the 2.0 sidebar is 326px, hero 155px (source 150px), and featured window begins at y=293 (source y=285). At 1280px the sidebar is 326px, hero 155px (source 164px), and featured window begins at y=293 (source y=299).
- Search includes the primary experience name, description, category and nested mode titles/descriptions. Category filters and intent buttons update the catalogue.
- Six-category catalogue and category counts are computed from the source-derived registry. Cross-lists do not create duplicate cards.
- Typed app contracts and a lifecycle host implement manifest/storage-owner checks, duplicate mount prevention, pause/resume/save, AbortSignal cancellation, reverse-order cleanup and failed-mount recovery.
- `ADR-0001` through `ADR-0006` record the shell, taxonomy/legacy bridge, data-ownership, lifecycle and browser visual-capture decisions.

## Focused local verification

- `node scripts/verify-registry.mjs`: PASS, 6 categories, 49 primary IDs, 15 nested modes, expected category counts, featured order, cross-list rules and special legacy routes.
- `node --experimental-strip-types scripts/verify-app-host.mjs`: PASS, manifest checks, duplicate mounts, lifecycle, cleanup order, abort signal, idempotent disposal and failed-mount cleanup.
- Global TypeScript compiler on app contracts, registry and homepage script with strict options: PASS.
- JSON parse of all project JSON and CSS syntax parse of all six app stylesheet files: PASS.
- A local Astro check/build was not run. The available Node runtime is 22.16.0, below the actual Astro 7.4.14 engine floor, and Astro packages are not installed in the isolated container.
- Exact-head Actions run `48777965920` on commit `a8c44f3` passed source-registry validation, dependency installation and app-host lifecycle tests, then stopped because Astro 7.4.14 requires Node `>=22.23.4` while the first workflow used `22.22.0`. The project engine, README, architecture decision and Actions setup were aligned to Node 22.23.4 in commit `8a2f56a`.
- Follow-up exact-head run `48778176730` used Node 22.23.4, passed registry validation, dependency installation and app-host tests, and reported 10 Astro diagnostics: a missing `workspaceModes` import and unsafe dynamic category-count lookups. Those were corrected.
- Exact-head run `48778416309` on `e3a5654` passed `astro check` with 0 errors, 0 warnings and 0 hints, then failed static prerender because a layout `<script src>` virtual bundle path could not be resolved.
- Exact-head run `48778643993` on `4b2fc21` reproduced the same prerender script-manifest error after changing to an Astro layout module import. This confirmed that the shared layout's controller should be served as an ordinary static public module instead of an Astro virtual script.
- Current implementation decision: `SiteLayout.astro` loads `/curioid/homepage.js` from `v2/public/` using an inline module script, avoiding Astro's generated layout script manifest entirely. The runtime has a single source file in `public/`; strict TypeScript `--allowJs --checkJs` is included in `npm run check:homepage`. The previous duplicated `src/scripts/homepage.ts` file has been removed.
- Exact-head Actions run `48779574494` passed on commit `63d7b15ada0aac4b26a67abe188f927fc97df79f`. Registry validation, app-host lifecycle tests, strict TypeScript checking of `public/homepage.js`, Astro check (0 errors, 0 warnings, 0 hints), and the static Astro build all passed. The built homepage resolves its controller from `/curioid/homepage.js` as a native module.
- Exact-head Actions run `48783337484` passed on commit `462396ce142c497021dfabc31b82ea162d4812c0`. It rebuilt the site, rechecked the registry and app host, installed Chromium, captured protected `main` and the 2.0 preview at all four sizes, and uploaded the paired artifact. The paired run also revalidated the four-card turn, carousel previous/next, Games filter (11 results), Espen Pro search (1 result) and no horizontal overflow.
- Paired geometry from that run: desktop source sidebar 326px, hero 150px, featured window y=285; preview sidebar 326px, hero 155px, featured window y=293. Laptop source hero 164px and featured y=299; preview hero 155px and featured y=293. Tablet and phone both have zero horizontal overflow; 2.0 shows the intended 2 and 1 cards respectively. Full page heights differ because the 2.0 shell includes more discovery and catalogue content. These measurements are not a pixel-match claim.
- The artifact summary reports `pairedScreenshotsAvailable=true` and `pixelComparisonPerformed=false`. Human visual review is still required. The custom-domain probe remained HTTP 403, while the paired source captures used the exact local `main@4fb229e` snapshot marked `v0.1.625`.

## Exact state and remaining acceptance

- Rebuild branch `rebuild/curioid-2.0-foundation` is pushed at `462396ce142c497021dfabc31b82ea162d4812c0`.
- Exact-head GitHub Actions run `48783337484` passed on `462396c` (push); pull-request run `48783346045` also passed. This includes source registry checks, app-host lifecycle tests, strict JavaScript/TypeScript, Astro checks, static build, protected-main source capture, 2.0 preview capture at all four sizes, responsive geometry assertions and catalogue interaction checks.
- Paired screenshot artifact: `https://github.com/stelioswinters/curioid/actions/runs/48783337484/artifacts/16520593899` (Artifact ID `16520593899`, available until 12 December 2026 at 12:32 UTC).
- The paired source uses protected `main` at `4fb229efa31144272f51c03135b5de3475507421`, whose root page marker is `v0.1.625`. The exact v0.1.628 archive remains the fuller recovered inventory/content reference. The custom-domain browser probe returns HTTP 403; this is recorded separately from the successful paired snapshot capture.
- PR #56 is open against `main` at `https://github.com/stelioswinters/curioid/pull/56`; it is not merged. Latest branch head is `462396ce142c497021dfabc31b82ea162d4812c0`, 41 files changed, 2,910 additions and zero deletions.
- Human visual review and pixel-level comparison remain pending. The source and preview images exist as pairs, but automated capture metrics do not establish aesthetic acceptance.
- No merge, preview deployment or production deployment has been completed.
- No root website files, DNS, production hosting, visitor data, service workers or browser storage were changed by this foundation work.

## Next actions

1. Review the paired screenshot artifact from run `48783337484` at `https://github.com/stelioswinters/curioid/actions/runs/48783337484/artifacts/16520593899`. The source and preview pairs exist at all four viewports and automation passes. Confirm visual balance, typography, spacing, card art/readability and mobile flow manually; keep pixel-level visual acceptance pending until that review is complete.
2. Keep PR #56 against `main` and leave production unchanged. Latest exact head is `462396ce142c497021dfabc31b82ea162d4812c0`; the exact-head push and pull-request workflows both passed.
3. After visual acceptance, continue Phase 3 storage/backup contracts, then use representative app pilots. Do not mass-migrate all apps before the pilots prove lifecycle and data ownership.
4. Keep all original routes and project data intact. No production cutover until the blueprint's complete acceptance gates and explicit authorization are met.


## Latest recovery and visual review - 11 December 2026

- Recovered this checkpoint against the live repository. `main` remains at `4fb229efa31144272f51c03135b5de3475507421`; the only open PR is #56 against `main`, and the only active rebuild branch found is `rebuild/curioid-2.0-foundation`.
- PR #56 remains open and unmerged. Its exact head before this artwork batch was `2708c6fdf485ea8047e3effc3c379e00ff9f4070`. Exact-head push run `48784013931` and PR run `48784021188` both completed successfully.
- Re-downloaded paired visual artifact `16520599291` from run `48784013931` and reviewed the source/preview artwork at desktop and phone sizes. The captures confirm the four-card turn and responsive flow, but the new page had replaced recognizable project-specific preview motifs with repeated generic symbols and shapes. This did not meet the homepage preservation requirement.
- Recovered and re-verified the Library source archive `CURIOID-v0.1.628-FINAL-GITHUB-SOURCE.zip`, SHA-256 `1e4297373c0581fa62acb50f531bdd6de824297e12597b0da8439a69c0ee8fb3`. Its original runtime defines dedicated motifs for DUO, Chroma Loom, Doors98, Spark Palace, KINETA, Food Foundry and the Museum.
- This batch restores lightweight, HTML/CSS-drawn, experience-specific artwork for all eight featured experiences, based on the verified source motifs. The title, category and description remain real HTML text above the artwork. No external images, libraries, or per-app runtimes are loaded by the home page.
- The four-card carousel, turn ordering, launch IDs and responsive breakpoints remain unchanged.
- Production and `main` remain untouched. No storage, visitor data, service worker, DNS, Pages configuration or deployment was changed.
- Exact implementation commit and CI evidence are recorded in the next checkpoint update after the branch push and exact-head workflow complete.


## Phase 3 storage foundation - 11 December 2026

- The latest artwork commit `5c095f12d167f9eb2c647cab0372d51e27969302` passed exact-head push run `48786978760` and PR run `48786990518`. Both ran the Astro checks/build and four-viewport Playwright capture.
- Artifact `16523644767` from PR run `48786990518` contains protected-main and new 2.0 screenshots for desktop, laptop, tablet and phone. Its summary reports all eight local captures HTTP 200, zero horizontal overflow, four/two/one visible 2.0 cards at the target breakpoints, and passed carousel, Games-filter and Espen Pro search interactions. `pixelComparisonPerformed=false`; human visual acceptance is still open.
- The new screenshot review confirms that the eight dedicated featured illustrations render. The overall 2.0 page is materially longer than the protected source because it presents more discovery and catalogue content. Keep visual hierarchy/content-density review open; do not describe the current homepage as a pixel match.
- Added ADR-0007 and a source-based legacy storage inventory. The verified v0.1.628 archive identifies existing data owners and databases, including Kernel, Doors98, Sandbox, UMBRA, Aether, HYPNOGRAFT, Browser Vault, Exchange and the non-portable Downloads connection.
- This Phase 3 batch adds a separate 2.0 IndexedDB record store, owner-bound app facade, JSON payload validation, OPFS content-addressed binary asset support, checksummed portable backup validation, restore planning and an explicitly approved restore path that requires a persisted pre-restore safety backup.
- No legacy database is opened by the new 2.0 storage adapter. No legacy localStorage key is copied, removed or changed. No visitor profile is read or written. Storage tests use synthetic in-memory records and synthetic binary bytes only.
- These files and their CI check are part of the current unpushed batch. Exact commit and workflow evidence will be added after the branch update and exact-head verification.


### Storage verification correction - 11 December 2026

- First exact-head push run `48788020845` stopped at `check:storage` because the `.mjs` test runner used TypeScript-only `type` import syntax. The catalogue registry check passed. Dependency install, Astro check/build and visual capture were skipped, so this run is a test-harness failure, not a site-build result.
- Corrected the runner to use standard JavaScript imports. Tightened the backup SHA-256 manifest so it includes complete record payloads and serialized asset payloads, in addition to scope metadata. Asset owner, namespace, ID, MIME type and timestamp are validated before an archive is accepted.
- The storage driver transaction result now has a safe typed initialization boundary. The next exact-head run must execute the storage tests, Astro check, static build and four-viewport browser capture.


### Node TypeScript import compatibility - 11 December 2026

- Exact-head push run `48788232025` reached the storage contract test and failed during module resolution: Node's direct type-stripping runner requires explicit `.ts` extensions on the imported storage modules. This occurred before Astro type-check/build or browser capture.
- Added explicit TypeScript import extensions throughout the new storage modules. The Astro TypeScript configuration already enables `allowImportingTsExtensions`, so browser build bundling and the Node test runner now share unambiguous module paths.
- OPFS namespaces are now mapped to a SHA-256 directory segment rather than a lossy slash replacement, preventing namespace path collisions.
- Next gate: both exact-head push and PR workflows must pass the storage contracts, Astro diagnostics/build and responsive browser capture.


### Strict storage type-check correction - 11 December 2026

- Exact-head push run `48788380258` reached Astro diagnostics after the storage script and prior checks. It reported five strict TypeScript errors: Web Crypto and Blob APIs rejected generic `Uint8Array<ArrayBufferLike>`; the manifest algorithm widened from the `SHA-256` literal; and closures captured a possibly undefined IDB transaction.
- Fixed byte handling by copying incoming bytes into an owned `ArrayBuffer` before Web Crypto or Blob APIs. Preserved the integrity algorithm as a literal type. Transaction event handlers now close over the locally initialized transaction. Removed unused storage helpers/imports.
- Tightened restore further: the caller must produce a complete pre-restore bundle (including app-collected OPFS bytes); the runtime validates its manifest and verifies every current structured record is represented before saving that bundle. Tests cover record payload tampering and reject incomplete safety backups before any write.
- Prior failure runs are retained as evidence. Only a passing exact-head push and PR run can clear this gate.


### Exact-head Phase 3 storage verification - 11 December 2026

- Storage type/build corrections are committed in `76acbc7de6c5c1079046a4d4c49532f9725a0db1`.
- Exact-head push run `48788750881` and PR run `48788757660` both completed successfully on that commit. The workflows passed the registry validator, app-host lifecycle test, storage contract runner, strict homepage TypeScript check, Astro diagnostics, static Astro build, Chromium setup, paired screenshots and browser interactions at desktop/laptop/tablet/phone.
- Paired artifact ID `16524193074` contains source and preview captures plus `summary.json`. All local captures returned HTTP 200; no horizontal overflow; featured cards visible 4/4/2/1; previous/next, Games filter and Espen Pro search passed. The report still sets `pixelComparisonPerformed=false`.
- Storage tests now check app namespace ownership, malformed/circular payload rejection, checksum mismatch for binary data and edited record payloads, duplicate backup keys, restore approval, safety-backup completeness and unrelated-data preservation. The test data is synthetic and in memory.
- A restore now requires the app owner to build a complete pre-restore bundle including any referenced OPFS files, and the runtime verifies that every current structured record appears before persisting the safety bundle. Asset contents are immutable/content-addressed in OPFS; cleanup/ref-counting remains deferred.
- Latest exact head at this point: `76acbc7de6c5c1079046a4d4c49532f9725a0db1`. PR #56 remains open and unmerged.
- Next batch adds a read-only legacy preflight: exact source database allowlist, existing-database enumeration before open, expected schema/store checks, exact primary-key reads in readonly transactions, and a bounded allowlisted localStorage reader. It must remain dormant until an app migration pilot explicitly calls it.


## Exact-head browser storage acceptance and source recovery - 11 December 2026

### Current rebuild source and CI

- Active rebuild branch: `rebuild/curioid-2.0-foundation`.
- Exact current branch head: `fe183777b80915c42a310794f1c40cb36d535489`.
- PR #56 is open, unmerged, not draft and mergeable. It remains the only active rebuild PR.
- Exact-head push workflow `48794566219` and pull-request workflow `48794576227` both completed successfully on `fe183777b80915c42a310794f1c40cb36d535489`.
- Both passed the source registry, app-host lifecycle, in-memory storage contracts, strict homepage type-check, Astro diagnostics, static build, real Chromium IndexedDB/OPFS storage test and four-viewport Playwright capture.
- Browser storage acceptance covers atomic concurrent saves, preservation of `createdAt`, app namespace isolation, complete payload checksum verification, OPFS binary write/read, tamper rejection at restore time, exact pre-restore safety backup, missing legacy DB preflight without creation, and persistence after page reload.
- Paired visual artifact `16527581642` is from push run `48794566219`. SHA-256: `e72d6c72330c5e3183c7baf387a870c0277786f71e23f24be8e3673d3948a2cc`. It includes source and preview full-page captures at desktop/laptop/tablet/phone and `summary.json`.
- Browser summary: all source and preview local routes HTTP 200; no horizontal overflow; 2.0 featured view 4/4/2/1; carousel next/previous, Games filter (11), and Espen Pro search (1) passed. `pixelComparisonPerformed=false`.
- Manual image review of desktop and phone confirms the larger four-card desktop turn, distinct experience artwork, readable artwork captions, preserved hero, and responsive catalogue. The 2.0 page is substantially longer than the old first viewport/source (more workshop, story and catalogue content); content-density and full visual acceptance remain open. On phone the category row is horizontally scrollable and shows a partial next chip; verify swipe/keyboard focus during mobile acceptance.

### Production/source discrepancy

- Current `main` is empty at commit `3855c3527db6b5ea1d71f32cba907b728f1c86a5`, with parent `4fb229efa31144272f51c03135b5de3475507421` (the last full v0.1.625 source snapshot).
- The GitHub Contents root at current `main` returns no files. Pages workflow `48787920345` reported a successful Jekyll build and deploy for the empty-tree commit. The custom-domain probe still returns HTTP 403 to the automation runner, so actual edge/cache delivery is unverified.
- Do not merge the current rebuild PR into the empty tree or deploy the incomplete shell. Keep the recovered `4fb229e` source and all local candidate material as rollback references.

### Verified v0.1.628 source archive and identified compatibility gap

- Located Library archive `CURIOID-v0.1.628-FINAL-GITHUB-SOURCE.zip` and its sidecar. Actual archive bytes and sidecar both verify to SHA-256 `1e4297373c0581fa62acb50f531bdd6de824297e12597b0da8439a69c0ee8fb3`.
- The separate REVIVAL audit's earlier recorded target hash `14ce481a...` does not match the retrieved file. Use the actual archive digest plus its matching sidecar (`1e429737...`) as the verified hash for this recovered file. Record the mismatch rather than silently accepting the audit's old value.
- Extracted archive contains 135 files and its root `index.html` reports `v0.1.628`. It includes `throat-lab.html`, `apps/audio/vocal-tract-app.js`, `apps/audio/vocal-tract-worklet.js`, `apps/audio/vocal-tract-mp3-worker.js`, the shared lexicon assets, and an Echonoise source revision with direct THROAT phrase handoff.
- Current rebuild branch's recovered legacy root is still v0.1.625. It contains the shared pronunciation dictionary data and earlier Echonoise lexicon code, but it does not contain `throat-lab.html` or the three vocal-tract runtime files. The registry currently points the THROAT experience to `throat-lab.html`, so that route is a concrete compatibility gap and must be fixed before release.
- The 1.628 archive is a recovered local candidate, not GitHub source and not a production deployment. Its `release-audit.json` includes historical post-release QA fields referring to older v0.1.590/v0.1.622 states; do not treat those fields as proof of 1.628 acceptance.
- No production files or visitor data have been changed by this work.

### Next highest-priority actions

1. Reconcile the verified v0.1.628 archive against the current v0.1.625 root source. Bring forward all required new app/asset files and reviewed changes, especially THROAT and Echonoise voice handoff. Verify all app routes, SRI values, CSP, root and HYPNOGRAFT service workers, and save compatibility. Do not copy stale release metadata blindly.
2. Build a deterministic combined static release assembly: new 2.0 homepage as `index.html`, complete preserved legacy launch routes/assets, and a distinct legacy homepage at `original.html` for fallback hash routes and personal tools. Add collision checks so legacy files cannot overwrite the new shell silently.
3. Design and test the service-worker/cache transition for the same `/curioid/` scope. The legacy runtime currently registers `service-worker-current.js`; do not assume the old worker is safe to use with a new 2.0 `index.html`. Preserve static app caches and every user project/store.
4. Only after the combined release candidate passes exact-head browser route checks, offline/update tests, backup/restore acceptance and the remaining product gates should the user-authorized live replacement be prepared. Keep `main` recoverable and generate the release ZIP/checksum from the exact accepted commit.


### Same-path release bridge preparation - 11 December 2026

- Added `original.html` as the required old-home destination for fallback hash launches and personal tools. Explicit legacy routes keep their direct stable paths.
- Added a deterministic combined-release assembler and regression tests. The assembler preserves the new Astro `index.html`, moves the old homepage to `original.html`, rejects missing catalogue routes and fails on conflicting files rather than silently overwriting.
- Added a conservative root `service-worker-current.js` transition worker in the Astro public assets. It uses the current `/curioid/` scope, keeps the normal waiting lifecycle, does not call `skipWaiting()`, does not delete legacy cache names, and only writes to its own 2.0 runtime cache.
- Root legacy source paths now participate in both push and pull-request CI path filters so compatibility changes are not skipped by CI.
- The combined assembly command remains opt-in until the recovered THROAT app route and other registry paths are complete. Do not mark the release bundle ready or deploy the empty main tree.
