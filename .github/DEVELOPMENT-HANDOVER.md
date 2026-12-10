# CURIOID Development Handover

**Status:** ACTIVE - candidate code checkpoint verified; human and external acceptance remain.
**Checkpoint:** 10 December 2026
**Repository:** https://github.com/stelioswinters/curioid

## Single source of truth
- Production: `main` / `d20f7305972ff26100b237c70293bf4bafee7a42` / `v0.1.621`.
- Candidate release: `v0.1.622`.
- Candidate branch: `fix/echonoise-healthcheck-source-audit-20261210`.
- Verified application/source checkpoint: `c415a3af2445bd21825d17554ea3dba55b837037`; 311 commits ahead of main, 0 behind at that application checkpoint.
- Latest checked branch head before this handover refresh: `ee3d7c4c9a73b597843e2543f1cc69d47f719b9a`; 312 commits ahead of main, 0 behind. It contains only this handover sync beyond the verified application commit.
- PR #55 is the one active review: https://github.com/stelioswinters/curioid/pull/55 (draft, open, mergeable, unmerged and undeployed).
- PRs #53 and #54 are superseded; their unique feature work is already in this candidate. Do not merge them separately.

## Completed product and architecture work
- Doors98 overlay/portal, viewport placement, taskbar/window behavior and shutdown/reboot recovery are implemented.
- Food Foundry has the focused Discovery Lab and deterministic six-service Expedition. Pantry v2/legacy saves, permanent discoveries, Kernel/Exchange compatibility and idempotent rewards are preserved.
- UMBRA, Aether and Echonoise have separate lazy binders, stable IDs, storage namespaces, adapters and lifecycle cleanup. Echonoise retains its Navigator, dock and all 12 tools/modes.
- AURA rehomings: ChromaForge -> Color Lab / Color Alchemist; SyntaxMuse -> Type Foundry; Polyhedron Studio -> Vector Mark Studio / Shape Composer; duplicate AetherDAW tone controls -> Echonoise. Legacy launch routes remain.
- CURIOID Inbox remains reference-only; Creator Workbench remains the authoritative planner; HYPNOGRAFT stores metadata-only project references; Release Office remains a separate publication dossier. PersonaVault, CritiqueDaemon and AURA Control Center remain distinct.
- Sandbox is a Doors98-hosted configurable builder, not another operating system. HYPNOGRAFT remains standalone. App Center -> HYPNOGRAFT and the legacy `#curioid=dreamforger` share alias are browser-covered.
- Tic-Tac-Toe theme specificity, Ubuntu 24.04 runner pin, release markers, runtime/module SRI, root/nested worker manifests, source inventory and compatibility contracts are synchronized.

## Latest exact-head CI and browser evidence
Application commit `c415a3af2445bd21825d17554ea3dba55b837037`:
- Push workflow [#48615361126](https://github.com/stelioswinters/curioid/actions/runs/48615361126): **success**.
- Pull-request workflow [#48615376900](https://github.com/stelioswinters/curioid/actions/runs/48615376900): **success**.
- Five Node regression suites: **84/84 passed** (22 + 12 + 10 + 30 + 10). The added performance-baseline regression passed.
- Release syntax, integrity, inventory and compatibility stages passed.
- Playwright/Chromium: **61 project routes**, **15 workspace aliases**, all **7 categories**, offline reload passed with **48/48 precache entries**, **0 first-party HTTP failures** and **0 uncaught page errors**.
- Browser coverage includes Doors98 shutdown/reboot, Food Foundry six-service Expedition and persistent rewards, Echonoise pattern/Vocal Synth/Piano Roll flows, Spark Palace keyboard close/reopen, DUO peer-invite authentication, mobile menu and responsive layouts.
- At viewport 1365 x 900: **0 horizontal-overflow findings** and **0 truncation findings**. Contrast audit checked 354 elements with no reported findings; image/gradient backgrounds were indeterminate.
- Health Check: **179 passed, 0 failures, 9 warnings**, no failed rows. The performance snapshot is captured before the Health Check begins. This run observed **0 long tasks and 0 long animation frames in the pre-audit observation window** and FCP 200 ms. LCP/CLS were not exposed and no app launch was measured in this page session. These are synthetic Chromium diagnostics, not field-device benchmarks.
- Full-system backup drill passed in disposable Chromium: exported the v2 backup to Browser Vault, changed a synthetic marker, restored it after reload, and verified a separate pre-restore safety copy remained. This proves the synthetic browser roundtrip, not recovery of a populated real user profile.

Latest handover-only follow-up `ee3d7c4c9a73b597843e2543f1cc69d47f719b9a`:
- Exact-head push workflow [#48616580938](https://github.com/stelioswinters/curioid/actions/runs/48616580938): **success**.
- Exact-head PR workflow [#48616591780](https://github.com/stelioswinters/curioid/actions/runs/48616591780): **success**.
- Repeated the release gates and real-browser acceptance successfully, including all 61 project launches, 15 aliases, 48/48 offline assets, 0 first-party HTTP failures, 0 uncaught page errors and the synthetic full-system backup/restore roundtrip.
- Latest PR-run Health Check: **179 passed, 0 failures, 9 warnings**; pre-audit sample observed **0 long tasks and 0 long animation frames**, FCP 192 ms. LCP/CLS remained unavailable in the test session.
- The Cloudflare Pages bot reported a successful PR branch-preview deployment for this checkpoint: https://1346e365.curioid.pages.dev. This preview is not the production custom domain and does not close the production-host verification gate.
- Full GitHub-source artifact [16438856514](https://github.com/stelioswinters/curioid/actions/runs/48616591780/artifacts/16438856514), extracted inner ZIP SHA-256 `b371d49929a846a8a0350197f6758116cab96de5f21cbc40f3d305137e300f66`; 125 files including 22 `.github/` entries. ZIP integrity and checksum verified. This is the saved source snapshot from the previous handover-only checkpoint; the next exact-head run will package the refreshed handover.
- Website-only source artifact [16439237924](https://github.com/stelioswinters/curioid/actions/runs/48616591780/artifacts/16439237924) is a deployment package, not the full GitHub repository backup.

## Health Check correction
The former snapshot ran late in the audit and included some of the audit's own heavy work. The snapshot now runs once at the start of `runCurioidHealthCheck`, the exported data identifies `before-health-check-run`, the long-task/frame rows state that the observation predates the audit, and audit elapsed time remains separate. A regression test prevents the capture being moved behind the audit workload. Updated SHA-256/SRI pins, homepage runtime cache key, service-worker manifest and inventory were checked by exact-head release CI.

## Remaining acceptance gates
1. Human balance/enjoyment playtesting for Food Foundry, Spark Palace and DUO.
2. Physical phone/tablet checks for touch, keyboard, screen-reader names, focus, contrast, zoom, reduced motion and responsive layouts.
3. DUO two-physical-device relay, reconnect and adverse-network testing.
4. Owner-controlled backup/restore with representative populated records and real device/profile data. The automated synthetic browser roundtrip is complete; real-profile acceptance is not. Never clear or modify visitor data as a shortcut.
5. Performance measurements on representative low-end and modern devices: cold-load transfer/parse, app-open time, retained memory/canvas sizes and repeated open/close cleanup. CI diagnostics are not device benchmarks.
6. Owner-side production custom-domain verification of HTML, assets, root/nested workers, caches and response headers. The successful branch preview is not a production-domain check; automated production requests encountered a Cloudflare challenge.

## Safeguards and execution
- PR #55 stays draft/open; no merge or production deployment has occurred. Production remains v0.1.621.
- No DNS/Cloudflare setting change, cache purge or visitor-data operation has been made.
- Preserve local stores, saved projects, snapshots, adapter ownership, aliases, history and backups.
- Keep this as the only live repository handover. Prefer substantial implementation batches, focused checks and exact evidence. Do not rerun an unchanged suite or create competing handovers/PRs.
- Distinguish committed, CI-verified, human-tested, merged and deployed. Never claim a device test or production deployment that has not happened.

**Next exact action:** address the remaining non-CI acceptance work in priority order: human playtesting, physical-device/accessibility checks and two-device DUO testing. Keep owner-controlled populated backup/restore, field-device performance and production custom-domain verification explicitly open until actually performed.
