# CURIOID 2.0 recovery and foundation checkpoint

**Recovery date:** 11 December 2026 (Europe/Athens)  
**Repository:** `stelioswinters/curioid`  
**Protected production branch:** `main`  
**Rebuild branch:** `rebuild/curioid-2.0-foundation`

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
- The local container Chromium capture attempt was blocked by the environment policy (`ERR_BLOCKED_BY_ADMINISTRATOR`) for both localhost and file URLs. No local screenshots were produced.
- A reproducible CI browser path has been added. The first Playwright run captured the 2.0 preview at all four viewports and passed the layout and interaction checks, but the current live domain returned HTTP 403 to the runner. The workflow now checks out protected `main` at exact commit `4fb229efa31144272f51c03135b5de3475507421`, serves it locally under `/curioid/`, and captures it beside the exact 2.0 preview. The custom-domain response is probed separately. This avoids treating a blocked live request as a fabricated source screenshot.

## Foundation implemented in the rebuild workspace

- Static Astro shell configured for `/curioid/` and static hosting.
- Responsive original-style homepage with eye brand, sidebar collections, search, intent choices, time picks, creative workshops, story spotlight, category catalogue and legacy personal-tool links.
- Eight featured cards in two fixed groups of four. Arrows advance by four. Tablet shows two at once and phone one at once, with native horizontal swipe within the same four-item group. There is no autoplay.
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

## Exact state and remaining acceptance

- Rebuild branch `rebuild/curioid-2.0-foundation` is pushed. The initial 38-file foundation batch is commit `a8c44f3`; follow-up commits align the Node engine, resolve Astro diagnostics, and move the homepage controller into one checked static browser module.
- Latest exact-head CI-verified commit at this checkpoint: `63d7b15ada0aac4b26a67abe188f927fc97df79f` (Actions run `48779574494`, conclusion `success`; pull-request run `48779581518`, conclusion `success`).
- Review PR #56 is open against `main` at `https://github.com/stelioswinters/curioid/pull/56`; it is not merged. The PR contains the foundation batch and follow-up corrections, with no production files removed.
- No merge, preview deployment or production deployment has been completed.
- No root website files, DNS, production hosting, visitor data, service workers or browser storage were changed by this foundation work.
- The old production marker in the v0.1.628 audit is v0.1.621, but the live custom-domain response was not independently verified. Do not conflate this with GitHub root v0.1.625.

## Next actions

1. Run the new Playwright capture workflow on the current rebuild head and review the paired desktop/laptop/tablet/phone screenshots. Verify 2.0 card counts, group navigation, category filtering, search and overflow from the recorded metrics. Keep visual acceptance pending until actual source/preview image pairs have been reviewed.
2. Keep the 2.0 review in PR #56 against `main`, leaving the production branch unchanged. Address any review findings with focused batches and exact-head CI. The currently recovered PR head is `63d7b15ada0aac4b26a67abe188f927fc97df79f`.
3. After visual acceptance, continue Phase 3 storage/backup contracts, then use representative app pilots. Do not mass-migrate all apps before the pilots prove lifecycle and data ownership.
4. Keep all original routes and project data intact. No production cutover until the blueprint's complete acceptance gates and explicit authorization are met.
