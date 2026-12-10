# CURIOID Development Handover

**Status:** ACTIVE — candidate source checkpoint CI-verified; human, physical-device and owner-controlled acceptance remain.
**Checkpoint date:** 10 December 2026
**Repository:** https://github.com/stelioswinters/curioid
**Scope:** This file is the sole live repository checkpoint. Product scope and priorities live in the Library master roadmap v5.0.

## Exact repository state
- Production: `main` / `d20f7305972ff26100b237c70293bf4bafee7a42` / `v0.1.621`.
- Candidate: `v0.1.622`, branch `fix/echonoise-healthcheck-source-audit-20261210`.
- Latest candidate HEAD: tracked directly by the current PR #55 head SHA; this forward commit applies the expanded Health Check lifecycle correction.
- Verified application/source checkpoint: `c415a3af2445bd21825d17554ea3dba55b837037`.
- Commits `ee3d7c4c9a73b597843e2543f1cc69d47f719b9a` and `728c101d08be0161605943658ce2f35d8e6b098a` are documentation/handover-only follow-ups after the application checkpoint; no runtime website source or release assets changed in those commits.
- Candidate distance recorded as 313 commits ahead of `main`, 0 behind.
- Sole active review: [PR #55](https://github.com/stelioswinters/curioid/pull/55), draft/open, unmerged and not a production deployment.
- PR #53 and #54 are superseded; their unique changes are included in PR #55. Do not merge them separately.
- Exact-head push/PR workflows #48622764449 and #48622781052 passed on earlier checkpoint 728c101d. Expanded Health Check commits through aac5f2f were then published, but browser acceptance found a duplicate OfflineAudioContext.close() after startRendering(). This forward update removes that invalid cleanup and adds a browser-contract regression. New exact-head CI is pending.

## Health Check diagnostic update
- The expanded Health Check covers the registered application matrix, live accessibility references/hidden focus, responsive preference styles, local WebRTC data-channel loopback, offline Web Audio rendering, generated image/canvas export, WebGL pixel readback and runtime resource churn.
- OfflineAudioContext now relies on automatic completion after startRendering(); the audit no longer calls close() on an already-closed context. The browser test asserts this lifecycle contract.
- The WebRTC canary uses same-browser host candidates only. It is not a two-device relay/network acceptance test.

## Completed product and architecture work
- Doors98 overlay/portal, viewport placement, taskbar/window behavior and shutdown/reboot recovery.
- Food Foundry Discovery Lab and deterministic seeded six-service Expedition; Pantry v2/legacy saves, permanent discoveries, Kernel/Exchange compatibility and idempotent rewards preserved.
- Independent lazy UMBRA, Aether and Echonoise binders; stable IDs, namespaces, adapters and lifecycle cleanup retained. Echonoise retains its Navigator, dock and all 12 tools/modes.
- AURA migrations: ChromaForge to Color Lab/Color Alchemist; SyntaxMuse to Type Foundry; Polyhedron Studio to Vector Mark Studio/Shape Composer; duplicate AetherDAW tone controls to Echonoise. Legacy launch routes preserved.
- CURIOID Inbox remains local/reference-only; Creator Workbench remains authoritative planner; HYPNOGRAFT stores metadata-only project references; Release Office remains a separate publication dossier. PersonaVault, CritiqueDaemon and AURA Control Center remain distinct.
- Sandbox is a Doors98-hosted configurable builder, not another OS. HYPNOGRAFT remains standalone. App Center handoff and legacy `#curioid=dreamforger` share alias are browser-covered.
- Tic-Tac-Toe theme specificity, Ubuntu 24.04 runner pin, release markers, runtime/module SRI, root/nested worker integrity, source inventory and compatibility contracts synchronized.
- Health Check captures performance before its own diagnostic workload; capture point/window are labelled, audit runtime is separate, regression coverage and dependent integrity hashes are synchronized.

## Completed verification — do not repeat without a trigger
At application checkpoint `c415a3af` (the later commits only changed this handover):
- Five Node suites: **84/84 passed**.
- Release syntax, integrity, inventory and compatibility stages passed.
- Playwright/Chromium: **61 project launches/routes**, **15 workspace aliases**, all seven categories; offline reload **48/48 precache**; zero first-party HTTP failures and zero uncaught page errors.
- Covered Doors98 shutdown/reboot; Food Foundry seeded Expedition and persistent rewards; Echonoise flows; Spark Palace keyboard close/reopen; DUO peer-invite authentication; mobile menu/responsive paths.
- At 1365px: zero horizontal-overflow and truncation findings. Contrast audit checked 354 elements with no reported findings; image/gradient backgrounds were indeterminate.
- Health Check: **179 passed, zero failures, nine warnings**. Pre-audit observation: zero long tasks/long animation frames; FCP 200ms. LCP/CLS and app-open timing unavailable; this is synthetic Chromium evidence, not a physical-device benchmark.
- Disposable synthetic full-system backup/restore roundtrip passed, including retention of a separate pre-restore safety copy. Real-profile recovery remains unaccepted.
- Source archive artifact [16442427165](https://github.com/stelioswinters/curioid/actions/runs/48622781052/artifacts/16442427165): 125 files including 22 `.github/` entries; SHA-256 `473c3e58a46ad02e008c6bf6f02c8ea7be16e499ae8687a36ea52b3b7ed9f844`. ZIP integrity and checksum were verified before Library upload. Website-only artifact 16445156075 is not the full repository archive.

## Remaining acceptance gates
1. Human playtesting/balance feedback: Food Foundry, Spark Palace and DUO.
2. Physical phone/tablet accessibility and responsive acceptance: touch, keyboard, screen-reader names, focus, contrast, zoom, reduced motion and orientation.
3. DUO two-independent-device relay, reconnect and adverse-network testing.
4. Representative populated backup/restore fixtures, followed separately by owner-controlled real-profile/device recovery. Never clear or modify live visitor/browser data as a shortcut.
5. Physical-device performance measurements on low-end and modern devices: cold-load transfer/parse, app-open time, retained memory, canvas backing sizes and repeated open/close cleanup. CI diagnostics are not field benchmarks.
6. Owner-side production custom-domain verification of HTML, assets, root/nested workers, cache behavior and response headers. Cloudflare challenge blocked automated production verification; branch-preview deployment is not production verification.

## Preview and deployment truth
GitHub/Cloudflare reported successful PR branch-preview deployment for `728c101d`; an independent external page fetch was unavailable. This is preview-bot evidence only. Production remains `main` / `v0.1.621`. No production merge/deployment, DNS/Cloudflare setting change, cache purge or visitor-data operation is claimed.

## Safeguards and next action
- Preserve stable IDs, aliases, data namespaces, adapters, saved projects, exports, user data, tags and Git history.
- Keep PR #55 as the sole candidate. Do not merge superseded PRs #53/#54 separately.
- Do not reopen passed tests absent source changes, failures, new acceptance criteria or a credible defect. Do not weaken tests or invent human/device evidence.
- Distinguish implemented, committed, pushed, CI-verified, human-accepted, merged and deployed.
- **Next action:** continue documentation/roadmap-only work if requested; otherwise the next engineering work must follow Library master roadmap v5.0. No runtime website change is authorized by this handover update.
