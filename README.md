# CURIOID

**Version: v0.1.621**
**Experimental browser games, music, art, and creative tools.**

CURIOID is a static browser-based creative playground. This repository's `main` branch is the canonical source of truth for the current public release. The website is published from the repository root under `/curioid/`.

## Current release and publication

- **Canonical release:** `v0.1.621`.
- **Canonical branch:** `main`.
- **Canonical branch:** `main`; the v0.1.621 source and maintenance tree is kept together here.
- **Last previously verified Pages build:** run [48121110199](https://github.com/stelioswinters/curioid/actions/runs/48121110199), commit `c3864e0c1908d07d8138660143df4dd179ad2013`. That build succeeded and its 96 public files matched the then-current source byte-for-byte, with one Jekyll-generated stylesheet.
- **Newer v0.1.621 correction:** the latest source also fixes Doors98 compact-window sizing. The shared stylesheet's late-loaded `height:auto` rule was overriding the intended compact window; the new CSS restores a 78vw × 76vh default, retains a deliberate expand-to-viewport state, updates SRI/service-worker digests and removes a duplicate inline style block. A new exact-head Actions and Pages build is required before claiming that this correction is deployed.
- **Repository maintenance:** the complete source/release tree includes 114 tracked files, including `.github/` workflows, verification scripts, security/runbook documentation and `.gitignore`. These maintenance files are required for safe ongoing development even though they are not public website assets.

### Custom-domain verification remains open

The GitHub Pages build/deploy is verified, but that does **not** certify the separate custom-domain delivery path. Search-indexed page captures from 2026-12-08 still surface older release markers (v0.1.615 at the homepage and v0.1.617 at `/index.html`). The available session cannot retrieve a normal, challenge-free custom-domain response to confirm what visitors currently receive. This is evidence of stale indexed captures, not proof of the current HTTP response. Do not claim custom-domain parity until the delivered HTML, service worker, asset hashes, cache behavior and response headers are verified from a normal owner-side browser or authorized origin path. No DNS, Cloudflare zone, cache or response-header setting has been changed here.

## Local preview

Use an HTTP server rather than opening `index.html` directly. Service workers, storage, embedded origins and other browser features require an HTTP(S) origin. From the repository root:

```sh
python -m http.server 8000
```

Then open `http://localhost:8000/`. Some production integrations, especially online DUO matchmaking, depend on external signaling and network services and cannot be fully exercised by a local preview.

## Verification

The repository has no production build step or runtime package dependency. Use a current Node.js release.

```sh
for file in .github/scripts/*.cjs .github/scripts/*.mjs; do
  node --check "$file"
done

node --test \
  .github/scripts/test-duo-property-rush.cjs \
  .github/scripts/test-duo-peer-auth.cjs \
  .github/scripts/test-duo-peer-transport.cjs \
  .github/scripts/test-curioid-home-layout.cjs

node --test .github/scripts/test-github-workflow-safety.cjs
node .github/scripts/report-curioid-release-hashes.cjs
node .github/scripts/verify-curioid-release.mjs
```

The release workflow also installs Playwright and Chromium and runs the catalogue, lifecycle, offline and responsive browser-acceptance suite. The suite currently covers all 61 registered project routes and 15 direct-link workspace aliases, plus the targeted app checks. A successful static or Node test run is not proof of exhaustive human interaction coverage, physical-device behavior or production CDN delivery.

The current source preflight has passed:

- 80/80 JavaScript-family syntax checks.
- 65/65 deterministic Node regression tests across five suites.
- 657/657 static release-integrity assertions.
- ZIP integrity and the public-file parity comparison described above.

The browser suite now returns to `#brandHome` after the 61-route sweep and waits for visible category cards before clicking them. A subsequent real-browser run then exposed a genuine Doors98 sizing defect: a late-loaded shared stylesheet forced the native OS window to content height (about 1,327 px in a 900 px viewport). The shared CSS now enforces a compact default and preserves explicit viewport expansion. A real Chromium run exposed a second issue with the restore hit target being offset by the blurred app overlay; the latest source anchors that control to the expanded room header and reserves the close-button column. The viewport-bound check remains a release gate until the new browser run passes. The new exact-head Playwright/Chromium run must pass before browser/offline/responsive acceptance is complete. Local Chromium navigation is blocked in this session by `ERR_BLOCKED_BY_ADMINISTRATOR`, so no local browser pass is claimed.

## Repository and release safety

- `main` is canonical. Release markers in the active HTML pages, Curioids build metadata, root service worker, nested HYPNOGRAFT document/worker and `release-audit.json` identify `v0.1.621`.
- PR #52 (`audit/live-v0.1.620-reconciliation`) is closed without merging. Do not merge or deploy that stale PR wholesale. Its remaining useful maintenance files were reconciled into the current `main` source tree.
- The Actions cleanup workflow is **manual only**, requires the exact phrase `DELETE COMPLETED RUNS OLDER THAN 30 DAYS`, and only targets completed runs older than 30 days. It does not run on a schedule.
- The source backup workflow creates a downloadable ZIP and SHA-256 checksum on pushes to `main`.
- Never commit credentials, private keys, `.env` files, browser profile data, visitor exports or other private user data.
- The source ZIP is a source snapshot, not a Git repository. It excludes `.git/`, local dependencies, caches, build outputs and visitor browser data.

## Important source areas

- `index.html` — homepage, discovery catalogue, shared shell and release identity.
- `site-runtime-current.js`, `projects-core.js`, `projects-category-*.js` — project loading and catalogue modules.
- `duo.html`, `duo-*.js` — DUO game catalogue, engines, rules, search and peer transport.
- `spark-palace*.js` and `spark-palace.html` — Spark Palace game and persistence adapters.
- `hypnograft/` — HYPNOGRAFT workspace, modules and its separate offline worker.
- `.github/scripts/` and `.github/workflows/` — automated checks, release verification, backups and maintenance safeguards.
- `release-audit.json` — release metrics, findings and explicit verification limitations.

## Release-integrity rules

When changing published assets, update every affected Subresource Integrity value, the root `service-worker-current.js` SHA-256 manifest, the nested `hypnograft/sw.js` manifest, and relevant release markers. Run the complete verifier after changing any published file. Never weaken or remove a failing integrity assertion to obtain a green result.
