# CURIOID Development Handover

**Status:** ACTIVE - candidate branch; source change in this checkpoint is awaiting exact-head CI.
**Checkpoint:** 10 December 2026
**Repository:** https://github.com/stelioswinters/curioid

## Current source of truth
- Production: `main` / `d20f7305972ff26100b237c70293bf4bafee7a42` / `v0.1.621`.
- Candidate release: `v0.1.622`.
- Candidate branch: `fix/echonoise-healthcheck-source-audit-20261210`.
- Previous verified candidate checkpoint: `c1d29270641e94412b473543707fa2a69cccfb58`; 310 commits ahead of main, 0 behind before this patch.
- PR #55 is the one active review: https://github.com/stelioswinters/curioid/pull/55 (draft, open, mergeable, unmerged, undeployed).
- PRs #53 and #54 are superseded; their unique feature work is already in this candidate. Do not merge them separately.
- Do not create another candidate branch, PR or handover.

## Completed product and architecture work
- Doors98 overlay/portal, viewport placement, taskbar/window behavior and shutdown/reboot recovery are implemented.
- Food Foundry has the focused Discovery Lab and deterministic six-service Expedition. Pantry v2/legacy saves, permanent discoveries, Kernel/Exchange compatibility and idempotent rewards are preserved.
- UMBRA, Aether and Echonoise have separate lazy binders, stable IDs, storage namespaces, adapters and lifecycle cleanup. Echonoise retains its Navigator, dock and all 12 tools/modes.
- AURA rehomings: ChromaForge to Color Lab / Color Alchemist; SyntaxMuse to Type Foundry; Polyhedron Studio to Vector Mark Studio / Shape Composer; duplicate AetherDAW tone controls to Echonoise. Legacy launch routes remain.
- CURIOID Inbox remains reference-only; Creator Workbench remains the authoritative planner; HYPNOGRAFT keeps metadata-only project references; Release Office remains a separate publication dossier. PersonaVault, CritiqueDaemon and AURA Control Center remain distinct.
- Sandbox is a Doors98-hosted configurable builder, not another operating system. HYPNOGRAFT remains standalone. App Center -> HYPNOGRAFT and the legacy `#curioid=dreamforger` share alias are covered by browser acceptance.
- Tic-Tac-Toe theme specificity, Ubuntu 24.04 runner pin, release markers, runtime/module SRI, root/nested worker inventories and compatibility checks are synchronized.

## Last exact-head CI and browser checkpoint
On previous code head `c1d29270641e94412b473543707fa2a69cccfb58`:
- Push workflow #48601722630: success.
- PR workflow #48601727803: success.
- All 61 project routes, 15 workspace aliases, seven categories, Sandbox -> HYPNOGRAFT, legacy share alias, Doors98 shutdown/reboot, Food Foundry six-service Expedition and persistent rewards, Echonoise flows, responsive layout and offline reload passed.
- Health Check: 179 passed, 0 failures, 9 warnings; no failed rows.
- Backup drill passed in disposable Chromium: exported v2 full-system backup to Browser Vault, changed a synthetic marker, restored it after reload, and verified a separate pre-restore safety copy remained. This does not replace owner testing with populated real-device data or prove user-profile recovery.
- Offline acceptance: 48/48 expected precache entries, 0 first-party HTTP failures, 0 uncaught page errors.
- Live Pages/custom-domain check was skipped because of the Cloudflare challenge. No production deployment was verified.

## Current source change - awaiting CI
- The Health Check previously collected page-performance metrics after running its own expensive category, DOM, storage and delivery audits. Its report was therefore counting part of its own work as site lag. The last browser report attributed the largest animation frames mainly to `health-check.js`.
- The performance snapshot is now captured once, at the beginning of the Health Check run, and the report labels that capture point. The audit's own elapsed time remains reported separately.
- Added a regression test that enforces the capture order and metadata.
- Updated the exact Health Check SHA-256/SRI pins, homepage runtime cache key/SRI, root service-worker integrity manifest and source inventory metadata. No project data, IDs, routes or storage keys were changed.
- Local focused/regression verification: 84 tests passed before this patch; the added regression test is included in the pending run. The local static release verifier cannot run from a source ZIP without Git metadata; CI is the authoritative full verifier.

## Remaining acceptance gates
1. Human balance/enjoyment playtesting for Food Foundry, Spark Palace and DUO.
2. Physical phone/tablet checks: touch, keyboard, screen reader, zoom, focus, reduced motion and responsive layouts.
3. DUO two-physical-device relay, reconnect and adverse-network acceptance. Browser-context simulation is not a substitute.
4. Full backup/restore with representative populated synthetic records and, separately, owner-controlled real-device/profile verification. Never clear visitor or user browser storage as a shortcut.
5. Performance measurements on representative low-end and modern devices: cold-load transfer/parse, app-open time, retained memory and repeated open/close cleanup. CI browser timings are not field benchmarks.
6. Owner-side production custom-domain verification: HTML, assets, root/nested workers, caches and response headers. Cloudflare-challenged automated checks remain unverified.

## Safeguards and execution
- PR #55 stays draft/open; no merge or production deployment has occurred. Production remains v0.1.621.
- No DNS/Cloudflare change, cache purge or visitor-data operation has been made.
- Preserve local stores, saved projects, snapshots, adapter ownership, aliases, history and backups.
- Keep this as the only live repository handover. Prefer substantial implementation batches, focused checks, and exact evidence. Do not rerun an unchanged suite or create competing handovers/PRs.
- Do not claim human, physical-device, production-host or deployment acceptance that has not happened.

**Next exact action:** recover the exact-head push and PR workflow result for this performance-baseline correction. If green, update this handover and the compact Library roadmap with that commit and evidence, then continue with the remaining human/device/networking/real-backup/performance/production gates.
