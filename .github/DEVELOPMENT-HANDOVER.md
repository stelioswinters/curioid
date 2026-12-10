# CURIOID Development Handover

**Status:** ACTIVE - candidate verified; external and human acceptance gates remain.
**Checkpoint:** 10 December 2026
**Repository:** https://github.com/stelioswinters/curioid

## Current source of truth

- **Production:** `main` / `d20f7305972ff26100b237c70293bf4bafee7a42` / `v0.1.621`.
- **Current candidate:** `v0.1.622`.
- **Candidate branch:** `fix/echonoise-healthcheck-source-audit-20261210`.
- **Exact verified candidate HEAD:** `b88fe8c8626818f865a2f7fa7b574f296001eb17`.
- **Comparison:** 290 commits ahead of `main`, 0 behind.
- **Active review:** [PR #55](https://github.com/stelioswinters/curioid/pull/55), draft, unmerged and undeployed.
- PR #53 and #54 are superseded. Their unique feature work remains in the surviving candidate history; do not merge them separately.

## Completed in the current candidate

- Doors98 overlay/portal, viewport placement and shutdown/reboot recovery are implemented.
- Food Foundry's focused Discovery Lab and deterministic six-service Expedition are integrated. Pantry v2/legacy saves, permanent discoveries, Kernel/Exchange compatibility and idempotent rewards are preserved.
- UMBRA, Aether and Echonoise use separate lazy binders with stable IDs, storage namespaces, adapters and lifecycle cleanup. Echonoise retains its Studio Navigator, dock and all 12 tools/modes.
- ChromaForge is rehomed to Color Lab / Color Alchemist; SyntaxMuse to Type Foundry; Polyhedron Studio to Vector Mark Studio / Shape Composer; redundant AetherDAW tone controls route to Echonoise. Legacy AURA launch routes remain.
- AURA's independent PersonaVault, CritiqueDaemon and Control Center remain in place because no semantically equivalent destination was established.
- Tic-Tac-Toe shared-theme specificity and the Ubuntu 24.04 LTS release-runner pin are fixed.
- Release version markers, category-loader SRI, homepage runtime hash, root/nested service-worker manifests, inventory and release checks are synchronized.

### AURA component decisions and integration (completed)

- **CURIOID Inbox:** retained as a local, reference-only inbox. It stores source/type/title/summary/timestamp and does not execute, sync or merge incoming material. It is not interchangeable with Exchange's copy-based receive flow. Preserve `aura-synthesis-curioid-inbox-v1` and every existing record.
- **Creator Workbench:** remains the authoritative local project planner. AURA now exports each workspace as `aura/creator-workspace`, including project details, milestones and up to six saved checkpoints. Publishing does not move or delete the original AURA project.
- **HYPNOGRAFT:** accepts the new AURA artifact and stores a metadata-only Asset Library reference: source project ID, template, status, version and checkpoint count. It does not duplicate the Creator Workbench project payload. Existing source references remain supported.
- **Release Office:** remains a distinct publication-preparation record with its dossier, checklist, asset metadata and versioned history. It is not merged into project planning or the local Inbox.
- AURA's original stores, adapters and compatibility routes remain intact.

## Exact-head verification - passed

Evidence below is tied to candidate HEAD `b88fe8c8626818f865a2f7fa7b574f296001eb17`.

- Push workflow [#48553355084](https://github.com/stelioswinters/curioid/actions/runs/48553355084): **success**.
- Pull-request workflow [#48553389149](https://github.com/stelioswinters/curioid/actions/runs/48553389149): **success**.
- Static syntax, regression, workflow-safety, inventory, release-integrity and compatibility stages passed.
- Real-browser Chromium acceptance passed, including the Creator Workbench export and HYPNOGRAFT metadata-reference path.
- Health Check: **174 passed, 0 failures, 11 warnings**. Warnings include environment/cache/diagnostic limitations; they are not device performance measurements.
- Offline reload: **passed across all 7 categories**, with **0 first-party HTTP failures**.
- Full source snapshot and verified `v0.1.622` source archive were uploaded after acceptance.

## Verified source artifacts

Both artifacts belong to successful PR workflow [#48553389149](https://github.com/stelioswinters/curioid/actions/runs/48553389149):

- **GitHub source snapshot:** [artifact 16410280109](https://github.com/stelioswinters/curioid/actions/runs/48553389149/artifacts/16410280109). SHA-256: `3e136bc95ecf04cc727e5af9dfff0a4b639c26284210d7401a66ce2cef0bed69`.
- **Verified source ZIP:** [artifact 16408606615](https://github.com/stelioswinters/curioid/actions/runs/48553389149/artifacts/16408606615). Artifact name: `curioid-v0.1.622-source-8073cf1288cc546ebfe15436d447d2fe67ca9b8d`. SHA-256: `0ceee0e6724a0eaa98ebb790d654f4a7667c9cf5ec5b03b8197bf9c2287d35a3`.
- GitHub Actions artifact retention is limited by repository policy. Download and store the ZIP promptly if it is needed as a durable backup. Keep the older v0.1.617 recovery backup until the new archive has been downloaded and checked.

## Remaining master-roadmap gates

1. **Sandbox / HYPNOGRAFT structure and route compatibility:** continue reviewing canonical product structure, Sandbox's Doors98-hosted role, legacy routes and launch aliases. Preserve existing IDs and saved project data; do not create duplicate OS shells or force unrelated migrations.
2. **Human playtesting:** balance and enjoyment testing for Food Foundry, Spark Palace and DUO remain open.
3. **Physical-device and accessibility acceptance:** real phone/tablet checks for touch, keyboard, screen reader, zoom, layout and focus behavior.
4. **DUO real-world networking:** two-device relay, reconnect and adverse-network tests remain open.
5. **Full-system backup/restore:** complete a real-browser export, clear/restart test environment and restore test without touching visitor data.
6. **Performance:** measure representative low-end and modern devices. Health Check warnings are not substitutes for these measurements.
7. **Production domain verification:** owner-side check of HTML, root/nested workers, assets, cache behavior and response headers. Automated requests encountered a Cloudflare challenge, so custom-domain delivery remains unverified.

## Release state and safeguards

- Candidate: `v0.1.622` / `b88fe8c8626818f865a2f7fa7b574f296001eb17`.
- PR #55 remains draft/open; no merge or candidate deployment has occurred.
- Production remains `main` / `v0.1.621`.
- No DNS/Cloudflare changes, cache purge or visitor-data changes were made.
- Preserve local stores, saved projects, snapshots, adapter ownership, route aliases, unique commits and backups.
- Keep this file as the only live repository handover and update it in place.
- Prefer meaningful implementation batches over repeated inspection. Record each failure once, fix its cause, and use focused checks; run the full release gate after code or release-integrity inputs change.
- Do not rerun an unchanged exact-head suite or create competing handovers/PRs.

**Next exact action:** continue the Sandbox / HYPNOGRAFT product-structure and legacy-route compatibility work. Apply the smallest safe corrections while preserving the existing launch aliases, project identities and stored data. Keep the release ACTIVE until all external and human acceptance gates above are completed.
