# CURIOID Development Handover

**Status:** ACTIVE - candidate verified; product and external acceptance work remains.
**Checkpoint:** 10 December 2026, 14:xx Europe/Athens
**Repository:** https://github.com/stelioswinters/curioid

## One current source of truth

- **Production branch / HEAD:** `main` / `d20f7305972ff26100b237c70293bf4bafee7a42`
- **Production version:** `v0.1.621`
- **Active candidate:** `v0.1.622`
- **Candidate branch:** `fix/echonoise-healthcheck-source-audit-20261210`
- **Accepted candidate HEAD:** `94ab7d2fba07c582de6e280c4527d3714f986cec`
- **Main comparison:** 270 commits ahead, 0 behind.
- **Active review:** [PR #55](https://github.com/stelioswinters/curioid/pull/55), open, draft, mergeable, unmerged and undeployed.
- PR #53 (Doors98) and #54 (Food Foundry) are superseded by PR #55. Their unique feature work is retained in the surviving candidate history. Do not merge them separately. Do not rewrite refs to imitate branch deletion; use the GitHub UI only after checking no open review uses a branch.

## Completed in the current candidate

- **Doors98:** native body-level overlay/portal, viewport hit-testing, window/taskbar placement and shutdown/reboot acceptance.
- **Food Foundry:** focused Discovery Lab and deterministic six-service Expedition. The `food-alchemy` identity, Pantry v2/legacy saves, permanent discoveries, Kernel/Exchange compatibility and idempotent rewards are preserved. Human balance/enjoyment playtesting remains open.
- **Standalone applications:** lazy UMBRA, Aether and Echonoise binders, preserving stable project IDs, data namespaces, Kernel/Exchange adapters and lifecycle cleanup. Echonoise has its Studio Navigator and window/audio dock; all 12 tools/modes and six storage identities remain, with optional lazy pronunciation lexicon.
- **ChromaForge -> Color Lab / Color Alchemist:** palette governance/archive behavior is rehomed; the legacy AURA launcher selects the correct Color Alchemist mode. The `aura-synthesis-palettes-v1` store and Kernel/Exchange contract are retained.
- **SyntaxMuse -> Composition Studio / Type Foundry:** KPI normalization, fourteen status indicators, local pronunciation/syllable/rhythm/alliteration/assonance/rhyme analysis, copy and plain-text export are integrated. The old AURA launcher remains as a compatibility route.
- **Polyhedron Studio -> Vector Mark Studio / Shape Composer:** the 3D study is rehomed in the correct workspace; the legacy AURA launcher opens the parent room and Shape Composer mode without a duplicate window.
- **AetherDAW -> Echonoise Studio:** the old AURA app contained 128 switches for the same C4 tone and a master level control, without distinct instruments, sequencer, arrangement or project store. Its legacy launcher now redirects to Echonoise, avoiding a redundant audio engine. No separate persistent AetherDAW project data was found or removed.
- **AURA components deliberately retained:** PersonaVault (fictional personnel registry with its own local archive), CritiqueDaemon (satirical standing/history display, not a project reviewer) and Control Center (AURA-specific narrative indicators and studio hum, not system-wide Sandbox settings). Do not send these to semantically unrelated destinations just to empty the AURA shell.
- **Other fixes:** Tic-Tac-Toe shared-theme specificity repair and Ubuntu 24.04 LTS release runner pin, including a workflow-safety assertion.
- **Release integrity:** v0.1.622 markers, HTML pages, Curioids metadata, homepage notice/footer, root/nested worker hashes, sitemap, SRI, audit, tests, workflow artifact names, README and source inventories are synchronized.

Stable IDs, prior data namespaces, compatibility paths and adapters were retained. No visitor browser data was cleared or destructively migrated.

## Exact-head verification - passed

All evidence below is tied to candidate HEAD `94ab7d2fba07c582de6e280c4527d3714f986cec`.

- Push workflow [#48547019297](https://github.com/stelioswinters/curioid/actions/runs/48547019297): **success**.
- Pull-request workflow [#48547026945](https://github.com/stelioswinters/curioid/actions/runs/48547026945): **success**.
- Five Node regression suites passed, including DUO property-rush, peer-auth, peer-transport, home/layout and GitHub workflow-safety coverage.
- Static syntax, release-integrity, inventory and workflow-safety stages passed.
- Playwright/Chromium: **174 passed, 0 failures**. Offline reload passed across all **7** offline categories. The four AURA redirects and SyntaxMuse controls are exercised by the browser run.
- Health Check: **174 passed, 0 failures, 11 warnings**. Warnings are environment/host/diagnostic limitations; they are not device performance measurements.
- The full source snapshot and verified v0.1.622 source archive were both uploaded after browser acceptance.

## Verified source artifacts

- Full GitHub source snapshot: [artifact 16405154932](https://github.com/stelioswinters/curioid/actions/runs/48547019297/artifacts/16405154932). Outer artifact ZIP SHA-256: `c76d31e7667aec1445d8ae1bfb3456fbd19675f0829833675a889856b88ab257`.
- Verified v0.1.622 source archive: [artifact 16406078863](https://github.com/stelioswinters/curioid/actions/runs/48547019297/artifacts/16406078863). Artifact name: `curioid-v0.1.622-source-94ab7d2fba07c582de6e280c4527d3714f986cec`. Outer artifact ZIP SHA-256: `877c49568fdd306b77c2e14e1dbacb8089f86aa1d171a93191372e35ffed9a6a`.
- Keep the latest full source archive as the current candidate backup. Do not delete the separate v0.1.617 recovery backup or any older artifact until the replacement archive is downloaded, inspected and stored safely.

## Next implementation batch

**CURIOID Inbox -> Kernel / Exchange compatibility review.**

The AURA inbox currently stores validated local reference records in `aura-synthesis-curioid-inbox-v1`. A record contains an ID, source, type, title, summary and received timestamp. Its UI explicitly treats incoming material as a reference, does not execute it, and does not automatically sync or merge it. The next task is to inspect the Kernel/Exchange receive path and decide whether the existing service can present these records without changing ownership or deleting the AURA store.

Required safeguards:
- Preserve the existing local inbox namespace and all records.
- Preserve original source project ownership and reference metadata.
- No automatic import, execution, sync or merge.
- Define a reversible adapter/route and test read, receive, delete, export, reload and old-record compatibility before retiring any AURA UI.
- If Kernel/Exchange has no semantically equivalent reference inbox, keep CURIOID Inbox as a focused standalone app or AURA component rather than forcing a poor migration.

After that, inspect Creator Workbench against HYPNOGRAFT project planning/snapshots and Release Office against HYPNOGRAFT release dossiers/assets. Keep Ministry of Mandatory Recreation as a standalone/Tiny Games experience. PersonaVault, CritiqueDaemon and Control Center stay in AURA unless a real destination is established.

## Remaining master-roadmap gates

1. Remaining AURA component decisions and safe migrations.
2. Sandbox/HYPNOGRAFT/product-structure and old-route compatibility work.
3. Human balance/playtesting for Food Foundry, Spark Palace and DUO.
4. Physical phone/tablet, keyboard/touch/screen-reader/zoom acceptance and real two-device DUO relay/reconnect/adverse-network testing.
5. Real-browser full-system backup/restore.
6. Performance measurements on representative low-end and modern devices.
7. Owner-side production-domain verification of HTML, root/nested workers, assets, cache behavior and response headers.

The custom-domain probe remains unverified because automated requests encountered a Cloudflare challenge. GitHub Actions/Pages branch acceptance does not prove custom-domain delivery. Production remains `main` / `v0.1.621`; no merge, production deployment, DNS/Cloudflare change or cache purge has occurred.

## Continuation and cleanup rules

- This file is the only live repository implementation checkpoint. Update it in place; do not create competing handovers.
- Keep one active candidate branch and one active PR for this combined website release.
- Treat work as complete only when supported by the exact source commit and its relevant test evidence.
- Do not repeat full CI suites for an unchanged commit when exact-head results remain valid. Apply meaningful changes in coherent chunks; run focused tests for changed behavior and the full release gate after code or release-integrity inputs change.
- Close duplicate PRs only after proving their unique commits are present in the surviving candidate. Closed PRs and Git history remain audit records.
- Delete completed branches only after proving their unique work survives and no open review needs them. Never force-move refs to imitate deletion.
- Preserve user data, local stores, adapters, route aliases, unique commits, tags, releases and backups.

## Release state

- Candidate version/HEAD: `v0.1.622` / `94ab7d2fba07c582de6e280c4527d3714f986cec`.
- Branch: `fix/echonoise-healthcheck-source-audit-20261210`.
- PR: #55 open/draft/mergeable/unmerged.
- Production main: `v0.1.621` at `d20f7305972ff26100b237c70293bf4bafee7a42`.
- Deployed: **no candidate deployment**.
- Custom domain: **not independently verified**.
- Latest verified source archive: artifact `16406078863` with SHA-256 recorded above.

**Next exact action:** inspect the AURA `universe` receive event and the Kernel/Exchange inbox UI/record contract on this candidate. Preserve `aura-synthesis-curioid-inbox-v1`; implement a non-destructive shared view only if the existing Exchange service can represent the same reference records without changing their meaning or ownership.

**Working preference:** recover from the actual current branch and this handover, then implement in coherent chunks. Prefer applying meaningful changes over repeatedly checking the same files or restarting unchanged tests. Record a failure once, repair its cause, and use one focused acceptance pass.
