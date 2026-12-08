## Current release candidate: v0.1.621

The active candidate is on PR #52, branch `audit/live-v0.1.620-reconciliation`. It corrects the Chromium launch-error detector so intentionally hidden descendants cannot be mistaken for visible failures, and adds an end-to-end Doors98 shutdown/reboot-to-READY check. The release workflow tests all 61 registered app routes and 15 direct-link workspace aliases, plus the targeted app, offline and responsive acceptance checks.

**Not yet released:** do not upload/deploy this candidate until the exact-head GitHub Actions workflow passes. Physical-device testing, exhaustive human interaction coverage, and custom-domain/Cloudflare delivery verification remain outside the automated checks.

# CURIOID

**Experimental browser games, music, art, and creative tools.**

CURIOID is a static browser-based creative playground. The repository contains the complete website source, its game and tool modules, offline service workers, and the verification workflow. The published site is served from the repository root under the `/curioid/` URL path.

## Local preview

Use a local HTTP server instead of opening `index.html` directly. Service workers, storage, embedded origins, and other browser features require an HTTP(S) origin. From the repository root, run one of these commands:

```sh
python -m http.server 8000
```

Then open `http://localhost:8000/`. Some production-only integrations, especially online DUO matchmaking, still require their external services and cannot be fully exercised by a local preview.

## Verification

The repository has no production build step or runtime package dependency. The deterministic Node regression suites can be run with a current Node.js release:

```sh
for file in .github/scripts/*.cjs .github/scripts/*.mjs; do node --check "$file"; done
node --test \
  .github/scripts/test-duo-property-rush.cjs \
  .github/scripts/test-duo-peer-auth.cjs \
  .github/scripts/test-duo-peer-transport.cjs \
  .github/scripts/test-curioid-home-layout.cjs
node --test .github/scripts/test-github-workflow-safety.cjs
node .github/scripts/report-curioid-release-hashes.cjs
node .github/scripts/verify-curioid-release.mjs
```

The GitHub Actions release workflow additionally installs Playwright and Chromium, runs the real-browser catalogue/offline acceptance suite, and packages the source archive. A passing static or Node test suite is not a substitute for physical two-device multiplayer, assistive-technology testing, or production hosting/header verification.

## GitHub publication and source recovery

The complete v0.1.620 public source has been uploaded to the repository's `main` branch. GitHub Pages built and deployed commit `d3bdbf2eee3b5086c6a1f8919d343aa8d91832d2` successfully (Actions run `48065827558`). The downloaded Pages build artifact contains the v0.1.620 release marker, the current tagline, and byte-identical copies of all 96 deployable files in this source package; GitHub Pages/Jekyll adds one generated stylesheet.

The original web upload omitted hidden repository files. A separate backup branch preserves the uploaded `main` commit, while the `audit/live-v0.1.620-reconciliation` branch restores `.github/`, the current release verifier, security and layout regression tests, workflows, handover documentation, and `.gitignore`. It also replaces the old all-completed-runs cleanup workflow with a manual-only workflow that requires an exact confirmation phrase and limits deletion to completed runs older than 30 days. Merge this branch only after its `Verify CURIOID website release` workflow completes successfully.

**Custom-domain delivery is not yet certified.** The current GitHub Pages artifact is v0.1.620, but an independent extraction of `https://stelioswinters.com/curioid/` still returned a v0.1.617 page. This may be a stale Cloudflare/browser cache or a different delivery path; it has not been conclusively diagnosed. Do not claim that every visitor receives v0.1.620 until the custom-domain HTML, worker bytes, asset hashes, cache behavior and response headers are verified from a normal browser or an approved origin path. No DNS or Cloudflare setting changes are included in this repository repair.

The ZIP is a source snapshot, not a Git repository; it intentionally excludes `.git/`, local dependencies, caches, and visitor browser data. To make a future local source update, clone the repository, extract the ZIP over the cloned repository root, and commit all files (including hidden `.github/` files). Do not upload the ZIP itself as a website asset.

## Important source areas

- `index.html` — homepage, discovery catalogue, shared shell, and release identity.
- `site-runtime-current.js`, `projects-core.js`, `projects-category-*.js` — project loading and catalogue modules.
- `duo.html`, `duo-*.js` — DUO game catalogue, engines, rules, search, and peer transport.
- `spark-palace*.js` and `spark-palace.html` — Spark Palace game and persistence adapters.
- `hypnograft/` — HYPNOGRAFT workspace, modules, and its own offline worker.
- `.github/scripts/` and `.github/workflows/` — automated checks and release packaging.
- `release-audit.json` — current release metrics, findings, and explicit verification limitations.

## Release safety

The current candidate source identity is **v0.1.621**. The production `main` branch remains on v0.1.620. The candidate is intended for the recovery branch `audit/live-v0.1.620-reconciliation` (PR #52), not a direct upload to `main`.

The previous exact-head GitHub Actions run on PR #52 reached the browser suite but failed because the test tried to click the discovery category cards while the app launcher had correctly hidden the discovery-home section after the 61-route sweep. The browser test now returns through `#brandHome`, waits for the discovery home and its category cards to become visible, and checks visibility again after each category return. This is a test-harness correction; it does not change published application assets. The browser test also accepts an optional `CURIOID_CHROMIUM_PATH` environment variable for local Chromium preflight; GitHub Actions continues to use the browser installed by Playwright.

The current source preflight passes all 80 JavaScript-family syntax checks, all 65 deterministic Node tests, and all 657 static release assertions. The local browser attempt is blocked by this environment's loopback policy (`ERR_BLOCKED_BY_ADMINISTRATOR`), so browser/offline/responsive acceptance is still pending. After restoring this package to PR #52 and committing it, require the `Verify CURIOID website release` workflow to pass on that exact new commit before merging or deploying. Do not treat the earlier failed run on commit `63c42daa1c59e815a4544d03e22c6ed6a6917dcb` as a pass.

Repair and documentation commits should not change the public version unless a deliberate user-facing release is being prepared. When published assets change, update their Subresource Integrity values and the root/nested service-worker manifests, then run the complete release verifier. Never weaken or remove a failing integrity assertion merely to obtain a green result.

Do not commit credentials, private keys, `.env` files, browser profile data, visitor exports, or other private user data.
