# CURIOID Development Handover

**Recovery checkpoint:** 2026-12-07 (Europe/Athens)  
**Repository:** [stelioswinters/curioid](https://github.com/stelioswinters/curioid)  
**Default branch:** `main`  
**Purpose:** Record the verified state after the interrupted development session. This is a handover record, not a release.

## Executive status

- Repository `main` is at **v0.1.615**: commit [`0c0babc7e8e2`](https://github.com/stelioswinters/curioid/commit/0c0babc7e8e2cde4281f6d8a4bd54060e20afca1).
- The public homepage currently reports **v0.1.614** in the available live-page snapshot: [stelioswinters.com/curioid](https://stelioswinters.com/curioid/).
- Therefore, repository source and the observed published homepage are **not aligned**. Do not describe v0.1.615 or v0.1.616 as deployed until the live homepage, service worker and asset hashes are verified.
- No production source changes or deployment actions were made during this recovery.
- No existing handover file was found at the checked standard root and `docs/` paths. This file establishes a canonical record on a separate documentation branch.

## Verified source history

| Item | Verified state |
|---|---|
| v0.1.614 | Commit [`0a0654986211`](https://github.com/stelioswinters/curioid/commit/0a06549862118e99aaef5020aa2577556e605045), 2026-12-07 13:45:53 UTC |
| v0.1.615 | Commit [`0c0babc7e8e2`](https://github.com/stelioswinters/curioid/commit/0c0babc7e8e2cde4281f6d8a4bd54060e20afca1), 2026-12-07 18:04:12 UTC |
| Relationship | GitHub compare reports v0.1.615 is exactly one commit ahead of v0.1.614, with no commits behind |
| Current source markers | `index.html` footer, `service-worker-current.js` release ID and `release-audit.json` all report v0.1.615 on `main` |
| DUO release PR | [PR #44](https://github.com/stelioswinters/curioid/pull/44), “Repair DUO sandbox loading, launch races and match-scoped P2P state”, merged 2026-12-07 18:04:13 UTC |

### What v0.1.615 contains

The merged release includes:
- Dictionary loading fixes for Word Fortune and Lexicon Tiles in opaque-origin sandboxed DUO frames, retaining SRI.
- Safer asynchronous DUO game launches, with mount failures propagated instead of silently creating a match.
- Match-scoped multiplayer packets, a versioned peer protocol and deterministic host/guest election to avoid simultaneous connection attempts.
- Safer catalogue diagnostics that do not alter persisted session/challenge state.
- Release identity and offline asset-integrity synchronization.
- Expanded Chromium acceptance coverage for online peer connection, game mounting, private-deal adapters, state synchronization and Chambers of Echoes Vocal Synth generation.

The PR explicitly notes that username-only matchmaking is not cryptographic peer authentication; that remains a separate security task.

## CI and test evidence

### v0.1.615

The associated GitHub Actions runs inspected were:
- [Verify CURIOID website release, run 932](https://github.com/stelioswinters/curioid/actions/runs/47886253870): completed successfully on **`main`**, push event, exact head SHA `0c0babc7e8e2cde4281f6d8a4bd54060e20afca1`.
- [Preserve CURIOID source snapshot, run 62](https://github.com/stelioswinters/curioid/actions/runs/47886253922): completed successfully on **`main`**; source archive creation and upload steps passed. This is a source backup, not a website deployment.
- [Verify CURIOID website release, run 933](https://github.com/stelioswinters/curioid/actions/runs/47888546688): completed successfully on `fix/healthcheck-hardening-v0616`, not on `main`; it checked the v0.1.615 base SHA associated with PR #45.

Run 932's main-branch verification reports:
- CI-helper syntax checks passed.
- DUO District Dash deterministic rules tests passed (22 tests, 0 failures).
- Release-hash reporting completed.
- The release contract/SRI/CSP/offline-cache verifier reported **620 checks passed**.
- Playwright/Chromium real-browser catalogue and offline acceptance passed.

**Correction to the initial recovery interpretation:** the main-branch run's live Pages probe was not skipped. Step 9 ran, but its log records an HTTP 403 response with `server=cloudflare` and `cf-mitigated=challenge`. The script then emitted: `CURIOID v0.1.615: LIVE DEPLOYMENT UNVERIFIED. Cloudflare challenged the GitHub Actions HTTP probe...`. It treats this known challenge as an explicit unverifiable state and exits without failing the overall CI job. Thus run 932 is green for source/browser verification, but it does **not** prove that v0.1.615 was delivered to production. Run 933's live probe was skipped because it ran on the PR branch.

The workflow at `.github/workflows/verify-curioid-release.yml` is read-only (`contents: read`) and verifies the site; it is not a Pages deployment workflow. The separate source-snapshot workflow only creates and uploads a source archive.

The checked-in `release-audit.json` on `main` reports 608 audit checks, 608 passed, 0 errors and 2 warnings. The CI release verifier's separate output reports 620 checks. These are different counters; neither is proof of production delivery.

### v0.1.616 candidate

[PR #45](https://github.com/stelioswinters/curioid/pull/45), “Repair CURIOID Health Check and release integrity (v0.1.616)”:
- **State:** open; not merged; not deployed.
- **Branch:** `fix/healthcheck-hardening-v0616`.
- **Recorded head:** `ba5b7b1927f308685576dfc680dd04aeb1082c71`.
- **Comparison with main:** 26 commits ahead, 0 behind.
- **CI:** [run 47893823839](https://github.com/stelioswinters/curioid/actions/runs/47893823839) completed successfully.
- Reported local-browser acceptance: Health Check 161 passed, 0 failures, 13 warnings; seven category bundles loaded; 61 projects registered; 46/46 offline assets cached; seven discovery controls clicked; six desktop Start menus checked; Doors98 layering and Chambers of Echoes workflows exercised; offline reload and seven offline category loads passed; zero first-party HTTP failures and zero uncaught page errors.
- The 13 warnings are deliberately retained and documented in the PR; they are not reported as failures.
- The candidate fixes Vocal Lexicon SRI pins, SHA-256/SHA-384 category descriptor parsing, the collection-sidebar width regression, Health Check browser acceptance and release hash reporting, then synchronizes the release markers and both offline manifests to v0.1.616.
- Run 978's live Pages probe was skipped because it ran on the PR branch, not `main`.
- **Production remains unverified:** delivered asset hashes and live edge headers are unverified, and the PR states that no production deployment was triggered.

**Do not merge PR #45 until the actual Pages publication path and a safe live verification method are established.** Its successful local CI is not evidence that production is ready.

## Other open pull requests — preserve, do not merge wholesale

| PR | State and branch comparison | Recovery assessment |
|---|---|---|
| [#43 Diagnose the remaining DUO word-game mount failure](https://github.com/stelioswinters/curioid/pull/43) | Open; branch is 15 commits ahead and 1 behind main | Diverged. The comparison includes runtime changes across 10 files, not only test diagnostics. Later PR #44 addresses the opaque-origin dictionary loading and launch lifecycle. Reconcile individual changes before any reuse. |
| [#32 Repair CURIOID OS launches (v0.1.602)](https://github.com/stelioswinters/curioid/pull/32) | Open; 10 ahead and 301 behind main | Very old baseline. Do not merge as a whole; inspect only for unique fixes not already in current main. |
| [#31 Repair v0.1.593 UI, DUO catalogue and Doors98 popups](https://github.com/stelioswinters/curioid/pull/31) | Open; 3 ahead and 386 behind main | Very old baseline. Its historic goals include Start-menu/popup state, text wrapping and DUO icon navigation, but wholesale merge is unsafe. Verify any residual requirement against current main first. |

No reviews or inline review threads were recorded on PR #45 at the time of this inspection.

## Publication gap and limits of this inspection

- The available live homepage snapshot shows footer version **v0.1.614**, while checked `main` files show **v0.1.615**.
- This proves a version mismatch in the evidence available; it does **not** establish whether the cause is Pages deployment configuration, publication delay, CDN/edge caching or another hosting issue.
- The live verification script uses cache-busting requests and checks the homepage release marker, service-worker release identity, all nine active HTML documents, CSP, SRI and the root/HYPNOGRAFT SHA-256 asset manifests. The **main-branch v0.1.615 run actually exercised this probe** and received a Cloudflare 403 challenge; the script explicitly recorded production as unverified rather than treating the challenge as a pass.
- A direct `curl` attempt from the recovery runtime could not resolve the domain (DNS resolution failure in that runtime). The web page snapshot was accessible, but response headers and delivered asset bytes were not independently inspected in this session.
- The GitHub tools available for this inspection exposed repository branches, commits, PRs, files and workflow jobs, but not the Pages settings/deployment history needed to determine which source/ref currently publishes the custom domain.

## Safest next actions

1. Inspect the repository's GitHub Pages publishing source and latest Pages deployment/environment history. Establish whether the custom domain publishes from `main`, an artifact workflow or another source. Do not assume the verifier workflow deploys anything.
2. Determine why the observed public homepage still reports v0.1.614 while `main` is v0.1.615. Use an owner-authorized browser or hosting/edge-approved verification path; inspect the homepage, `service-worker-current.js`, release markers, runtime SRI and delivered manifest-pinned asset bytes.
3. Do not force a deployment, purge caches broadly, or merge v0.1.616 until the publication path is understood and the matching v0.1.615 release can be verified safely.
4. Once v0.1.615 is confirmed live, re-run the production verifier from an eligible `main`/release context or equivalent owner-approved path. Keep response-header, asset-hash and browser-cache checks distinct from local CI results.
5. Re-review PR #45 against the verified live baseline. If accepted, promote its complete release-integrity set atomically; never cherry-pick only the HTML version markers or only the service-worker hashes.
6. Reconcile the stale open PRs by inspecting individual unique changes against current main. Do not merge their divergent branches wholesale.
7. Preserve all browser-local user data. No recovery step should clear IndexedDB, saved projects, OS packages, Browser Vault artifacts or backups.

## Recovery-session actions

- Inspected repository, default branch, recent commits, branches, open PRs, comparisons, release files and relevant GitHub Actions job steps.
- Confirmed the repository/live version mismatch and the missing production-verification evidence.
- Did not alter production code, merge a PR, trigger a deployment, rewrite a branch or delete any branch.
- Created this handover record on separate branch `docs/recovery-handover-2026-12-07`. It is stored at `.github/DEVELOPMENT-HANDOVER.md`, outside the public file inventory, and is not merged into `main`.
- Confirmed the main v0.1.615 CI run 932's live probe result from the actual job log: Cloudflare HTTP 403 challenge; production remains unverified.
- Detected and corrected a recovery-document placement issue: the root-level Markdown file was counted as a 95th public file by the strict 94-file release verifier. Moved the document under `.github/` and removed the root-level file; no site assets or release metadata were changed.
