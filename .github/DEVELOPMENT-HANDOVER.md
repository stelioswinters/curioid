# CURIOID Development Handover

**Status:** ACTIVE  
**Updated:** 10 December 2026, Europe/Athens  
**Repository:** https://github.com/stelioswinters/curioid

## One current source of truth

- **Production branch:** `main`
- **Production HEAD:** `d20f7305972ff26100b237c70293bf4bafee7a42`
- **Production release:** `v0.1.621`
- **Active candidate:** `v0.1.622`
- **Candidate branch:** `fix/echonoise-healthcheck-source-audit-20261210`
- **Candidate HEAD:** `efa2195497335a3f9077995a722c3f7e250a54e3`
- **Active review:** [PR #55](https://github.com/stelioswinters/curioid/pull/55), draft, open, mergeable, unmerged and undeployed.
- **Main comparison:** candidate is 208 commits ahead and 0 behind main.

PRs #53 (Doors98) and #54 (Food Foundry) are now **closed as superseded**, not merged. Their complete feature heads remain in PR #55's history: #53 head `a8734ee1cc10a4b92d08d955ca6bd2206ce6b2db` is an ancestor 141 commits behind; #54 head `c5694c8e62528af3c02e9594d1a0cf9d1b396570` is an ancestor 88 commits behind. Their unique work is preserved in the candidate. Do not reopen or merge them separately unless new, missing changes are discovered.

## Completed in the current candidate

- **Doors98:** body-level OS overlay/portal, viewport hit-testing and restoration, window/taskbar placement and shutdown/reboot browser acceptance.
- **Food Foundry:** focused Discovery Lab and deterministic six-service Expedition; preserves the `food-alchemy` identity, Pantry v2 and legacy save path, permanent discoveries and idempotent rewards.
- **Standalone applications:** lazy UMBRA, Aether and Echonoise binders, preserving project IDs, data namespaces, Kernel/Exchange adapters and lifecycle cleanup.
- **Echonoise Studio:** Navigator and window/audio dock; retains all 12 tools/modes, six storage keys and optional lazy pronunciation lexicon.
- **Other fixes:** Tic-Tac-Toe shared-theme grid specificity and Ubuntu 24.04 LTS release runner pin.
- **Release integrity:** v0.1.622 markers, service-worker manifests, nested worker hashes, SRI, sitemap, tests, release workflow artifact names and source inventories synchronized.
- **Repository docs:** README, release audit, operating-system inventory and source-maintenance/security guidance reflect the candidate state.

Stable project IDs, old data namespaces, compatibility paths, optional resources and adapters were retained. No user/visitor browser data was cleared or migrated.

## Exact-head verification

Both required Actions workflows passed for candidate HEAD `efa2195497335a3f9077995a722c3f7e250a54e3`:

- Push workflow [#48525019607](https://github.com/stelioswinters/curioid/actions/runs/48525019607): success.
- Pull-request workflow [#48525025789](https://github.com/stelioswinters/curioid/actions/runs/48525025789): success.
- Five Node regression suites: **81/81 passed**.
- Static release verifier: **669/669 passed**; 99 public files, 9 HTML documents, 74 JavaScript files, 65 SRI pins, 5 CSP hashes and 66 root plus 29 nested HYPNOGRAFT worker hash entries.
- Playwright/Chromium: **61 registered routes**, **15 direct-link workspace aliases**, all **7 offline categories**, offline reload passed, **0 first-party HTTP failures**.
- Health Check: **173 passed, 0 failures, 11 warnings**. These include environment/host/diagnostic limitations; they are not field-device performance measurements.

## Current verified source archive

- GitHub Actions full source artifact: [16393018695](https://github.com/stelioswinters/curioid/actions/runs/48525025789/artifacts/16393018695).
- Archive: 125 entries, including 22 `.github/` files.
- Inner source ZIP SHA-256: `8a83e388834bfe3fcab70503cef72b74dfc1d78780bfe064aa3da47b37332f9a`.
- Outer Actions archive SHA-256: `5577568a8287a5a1de1e5c9dbeb5aa56de63218bdd91e3a2d9091fb6fdd09f79`.
- The archive passed ZIP integrity and embedded checksum checks.

## Next implementation batch

**AURA / ChromaForge into Color Lab.** Compare ChromaForge's fixed three-neutral palette, CSS token copy and saved palette archive with the existing Color Lab / Color Alchemist / Palette Extractor / Gradient Atlas behavior. Integrate only the nonduplicative governance/archive workflow.

Non-negotiable compatibility:
- Preserve `aura-synthesis-palettes-v1` and the existing AURA Kernel/Exchange export contract until a tested reversible migration exists.
- Do not retire the AURA shell or adapter while its other components still need destinations.
- Test archive creation, retrieval, deletion, reload, export/import and old-save compatibility.
- Update the source inventory, tests, release hashes/SRI/service worker and audit files after any code change.

## Remaining master-roadmap gates

1. Rehome remaining AURA components by actual behavior and data contract: SyntaxMuse, Polyhedron Studio, AetherDAW, PersonaVault, CritiqueDaemon, Control Center, CURIOID Inbox, Creator Workbench, Release Office and Ministry of Mandatory Recreation.
2. Finish remaining Sandbox/HYPNOGRAFT/product-structure decisions and old route compatibility checks.
3. Human Food Foundry, Spark Palace and DUO balance/playtesting.
4. Physical phone/tablet, broad keyboard/touch/screen-reader/zoom acceptance, real two-device DUO relay/reconnect/adverse-network tests, and a real-browser full-system backup/restore exercise.
5. Measure performance on representative low-end and modern devices; do not infer RAM or field responsiveness from source size or CI synthetic timings.
6. Owner-side production-domain verification of HTML, root/nested workers, asset bytes, caches and response headers.

The production-domain probe was skipped because automated requests encountered a Cloudflare challenge. GitHub Pages branch-preview success does not prove custom-domain delivery. Production remains `main` / `v0.1.621`; no merge, production deployment, DNS/Cloudflare change or cache purge has occurred.

## Cleanup and continuation rules

- Keep this handover as the **only live implementation checkpoint**. Replace it with the latest state instead of appending repeated dated summaries.
- Keep one active candidate branch and one active PR for this combined website release.
- Do not repeat full CI suites for an unchanged exact commit when valid exact-head results already exist. Run targeted checks for docs-only edits; run full release checks after code or release-integrity changes.
- Close duplicate PRs only after proving their unique commits are present in the surviving candidate. Closed PRs and Git history remain audit records.
- Delete completed branches only after proving all unique work is safely present in main or the surviving candidate and no open review uses the branch. Keep main and the active candidate. Preserve independent DREAMFORGER/community-chat work unless separately reconciled.
- Keep one current full-source ZIP in the Library root. Move a distinct older full-project backup to an archive folder instead of confusing it with current source. Delete superseded release candidate ZIPs and one-off readiness reports only after the current archive is stored and verified.
- Never delete code, data namespaces, adapters, route aliases, unique commits, tags, releases or backups merely to make the repository look smaller.

## Release state

- Source candidate: `v0.1.622` at `efa2195497335a3f9077995a722c3f7e250a54e3`.
- PR: #55 open/draft/unmerged.
- Production main: `v0.1.621` at `d20f7305972ff26100b237c70293bf4bafee7a42`.
- Deployed: no candidate deployment.
- Custom domain: not independently verified.
- Current source archive: verified; checksum above.

**Next exact action:** inspect the ChromaForge source and Color Lab destination binders on the active candidate, then make one data-compatible extraction batch with tests before touching release hashes.


## Repository hygiene checkpoint — 10 December 2026

- The Library master handbook was upgraded to version 3.0 and now records the current v0.1.622 candidate, exact-head verification, next task and cleanup policy. It remains the only master roadmap.
- PR #53 and #54 were closed as superseded, not merged, after confirming their complete feature heads are ancestors of PR #55. Their work remains preserved in PR #55's source history.
- PR #55 remains the only active combined review. Its current head is `undefined`.
- Candidate remains `208` commits ahead and `0` behind main.
- The current exact-head test evidence remains valid because this checkpoint changes documentation only; no code or release-integrity inputs changed. Do not rerun the full suite for this documentation-only commit.
- A stale-archive inventory was completed in the Library. The current v0.1.622 source ZIP and its checksum wrapper are retained. The unique v0.1.617 full-project backup is retained as a recovery asset. Older release-candidate archives and duplicate readiness reports are candidates for removal only after they are safely grouped/verified; no visitor data or source history is affected.
- GitHub branch deletion is not available through the connected operations. Do not force-move refs to imitate deletion. Superseded branch refs can be removed through GitHub's branch UI after the owner reviews this checkpoint.
- Next implementation task remains ChromaForge palette governance/archive integration into Color Lab, preserving `aura-synthesis-palettes-v1` and Kernel/Exchange compatibility.
