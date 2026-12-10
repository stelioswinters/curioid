# CURIOID Development Handover

**Status:** ACTIVE - candidate branch; latest full release gate is pending.
**Checkpoint:** 10 December 2026
**Repository:** https://github.com/stelioswinters/curioid

## Single source of truth

- **Production:** `main` / `d20f7305972ff26100b237c70293bf4bafee7a42` / `v0.1.621`.
- **Candidate:** `v0.1.622`.
- **Candidate branch:** `fix/echonoise-healthcheck-source-audit-20261210`.
- **Latest branch HEAD:** `8df6bf628afd9d03993f3c251b071e286cdff010`.
- **Comparison:** 309 commits ahead of `main`, 0 behind.
- **Active review:** [PR #55](https://github.com/stelioswinters/curioid/pull/55), draft, open, unmerged and undeployed.
- PR #53 and #54 are superseded. Their unique feature work remains in the surviving candidate history; do not merge them separately.
- Do not create another candidate branch, PR or handover.

## Completed product and architecture work

- Doors98 overlay/portal, viewport placement and shutdown/reboot recovery are implemented.
- Food Foundry's focused Discovery Lab and deterministic six-service Expedition are integrated. Pantry v2/legacy saves, permanent discoveries, Kernel/Exchange compatibility and idempotent rewards are preserved.
- UMBRA, Aether and Echonoise use separate lazy binders with stable IDs, storage namespaces, adapters and lifecycle cleanup. Echonoise retains its Studio Navigator, dock and all 12 tools/modes.
- ChromaForge is rehomed to Color Lab / Color Alchemist; SyntaxMuse to Type Foundry; Polyhedron Studio to Vector Mark Studio / Shape Composer; redundant AetherDAW tone controls route to Echonoise. Legacy AURA launch routes remain.
- AURA's independent PersonaVault, CritiqueDaemon and Control Center remain distinct because no semantically equivalent destination was established.
- Tic-Tac-Toe shared-theme specificity and the Ubuntu 24.04 LTS release-runner pin are fixed.
- Release version markers, category-loader SRI, homepage runtime hash, root/nested service-worker manifests, inventory and release checks are synchronized.
- Sandbox is a Doors98-hosted configurable builder, not an eighth independent operating system. HYPNOGRAFT remains a canonical standalone app. Sandbox App Center → HYPNOGRAFT handoff and the legacy `#curioid=dreamforger` share alias are covered by the browser suite. Do not duplicate Sandbox as an independent OS or remove the alias.

### AURA component decisions and integration (completed)

- **CURIOID Inbox:** retained as a local, reference-only inbox. It stores source/type/title/summary/timestamp and does not execute, sync or merge incoming material. It is not interchangeable with Exchange's copy-based receive flow. Preserve `aura-synthesis-curioid-inbox-v1` and every existing record.
- **Creator Workbench:** remains the authoritative local project planner. AURA exports each workspace as `aura/creator-workspace`, including project details, milestones and up to six saved checkpoints. Publishing does not move or delete the original AURA project.
- **HYPNOGRAFT:** accepts the AURA artifact and stores a metadata-only Asset Library reference: source project ID, template, status, version and checkpoint count. It does not duplicate the Creator Workbench project payload. Existing source references remain supported.
- **Release Office:** remains a distinct publication-preparation record with its dossier, checklist, asset metadata and versioned history. It is not merged into project planning or the local Inbox.
- AURA's original stores, adapters and compatibility routes remain intact.

## Last fully verified exact-head release gate

The last fully passed exact-head code checkpoint was `f187e6062006efe8c2d7595142c4db5068a6d9e4`.

- Push workflow [#48564335967](https://github.com/stelioswinters/curioid/actions/runs/48564335967): **success**.
- Pull-request workflow [#48564348422](https://github.com/stelioswinters/curioid/actions/runs/48564348422): **success**.
- Static syntax, regression, workflow-safety, inventory, release-integrity and compatibility stages passed.
- Real-browser Chromium acceptance passed: all 61 project routes, all 15 workspace aliases, seven category bundles, Sandbox → HYPNOGRAFT and the legacy share route, Doors98 shutdown/reboot, Food Foundry six-service Expedition and persistent rewards, Echonoise flows, mobile/responsive layout, DUO peer invite authentication and offline reload.
- Offline acceptance passed across all 7 categories; 48/48 pre-cache assets verified; 0 first-party HTTP failures; 0 uncaught page errors.
- Health Check: **177 passed, 0 failures, 10 warnings**. Warnings included local test-server response headers, cache metadata not reported, static sink inventory requiring source review, denied persistent-storage request, unavailable WebGPU adapter, long-task/frame diagnostics and no registered full-system backup.
- Layout audit at the tested desktop viewport reported 0 horizontal overflow and 0 truncation findings; contrast audit reported no findings in 354 checked elements. This is not a physical-device or screen-reader acceptance claim.

## Current in-progress backup acceptance

Commit `8df6bf628afd9d03993f3c251b071e286cdff010` adds a real full-system backup/restore browser drill in the isolated Playwright profile.

- Uses a synthetic `curioid-ci-full-system-backup-marker-v1` localStorage key.
- Exports a current v2 `curioid-local-system-backup` through Doors98 System Center into Browser Vault.
- Confirms the exported backup contains the pre-restore marker, changes that marker, then imports the backup through the real file input and accepts the real restore confirmation.
- Waits for the page reload, verifies the original marker is restored, and verifies a separately saved pre-restore safety backup remains in Browser Vault.
- The test runs only in the disposable CI browser profile; it does not clear or modify a visitor's browser data.
- Exact-head push workflow [#48601441159](https://github.com/stelioswinters/curioid/actions/runs/48601441159) and PR workflow [#48601446903](https://github.com/stelioswinters/curioid/actions/runs/48601446903) were queued at this checkpoint. **Do not mark the backup drill complete until one of these exact-head browser runs passes.** If it fails, fix the cause and run the focused/full CI gate once on the corrected commit.

## Verified source artifacts from the previous passed checkpoint

Both artifacts belong to successful PR workflow [#48564348422](https://github.com/stelioswinters/curioid/actions/runs/48564348422):

- **GitHub source snapshot:** artifact [16414322136](https://github.com/stelioswinters/curioid/actions/runs/48564348422/artifacts/16414322136).
- **Verified source ZIP:** artifact [16414506431](https://github.com/stelioswinters/curioid/actions/runs/48564348422/artifacts/16414506431), `curioid-v0.1.622-source-f187e6062006efe8c2d7595142c4db5068a6d9e4`.
- Uploaded ZIP SHA-256: `54e223c5d3a9b881de0375b9e005a1659c22e7e730940ca53adb08aa3f25babf`.
- GitHub Actions artifact retention is short. Download and store the ZIP outside GitHub promptly if it is needed as a durable backup. Keep the older v0.1.617 recovery backup until the newer archive is downloaded and checked.

## Remaining acceptance gates

1. **Backup/restore:** finish the exact-head end-to-end Browser Vault backup and restore run described above. Confirm the Health Check can verify the retained safety backup.
2. **Human playtesting:** balance and enjoyment testing for Food Foundry, Spark Palace and DUO.
3. **Physical-device and accessibility acceptance:** real phone/tablet checks for touch, keyboard, screen reader, zoom, layout and focus behavior.
4. **DUO real-world networking:** two physical devices, relay/reconnect and adverse-network tests. The two-context browser test is not a substitute.
5. **Performance:** measure representative low-end and modern devices. The previous synthetic Chromium long-task/frame warnings are not device benchmarks and must not be presented as such.
6. **Production domain and host configuration:** owner-side verification of HTML, root/nested workers, assets, cache behavior and response headers. Automated requests encountered a Cloudflare challenge; local test-server security-header warnings do not prove the live Cloudflare headers are missing.

## Release safeguards and working method

- PR #55 stays draft/open until all release, human and external acceptance gates are complete. No merge or candidate deployment has occurred.
- Production remains `main` / `v0.1.621`.
- No DNS/Cloudflare changes, cache purge or visitor-data changes were made.
- Preserve local stores, saved projects, snapshots, adapter ownership, route aliases, unique commits and backups.
- Keep this file as the only live repository handover and update it in place.
- Prefer meaningful implementation batches over repeated inspection. Record each failure once, fix its cause, and use focused checks. Run the full release gate after source or release-integrity inputs change.
- Do not rerun an unchanged exact-head suite or create competing handovers/PRs.

**Next exact action:** recover the result of PR workflow #48601446903 / push workflow #48601441159 on commit `8df6bf628afd9d03993f3c251b071e286cdff010`. Complete any backup test failure; if passed, update this handover and the compact Library roadmap with the exact successful workflow evidence. Then continue the remaining human/device/networking/performance/production acceptance gates.
