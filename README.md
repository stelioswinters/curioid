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

## GitHub restoration and upload

This ZIP is a source snapshot, not a Git repository; it intentionally excludes `.git/`, local dependencies, caches, and visitor browser data. Extract it into a clean working directory. To restore an existing repository, copy **all** extracted files and folders into the repository root, allow same-path files to be replaced, and commit the complete result. Do not upload the ZIP file itself as a website asset.

The current GitHub `main` branch needs source restoration before it can be treated as a release branch: its latest history removed the prior source tree. This package restores the website and verification workflow. It also replaces the old scheduled workflow-run deletion file with a manual-only, 30-day-limited cleanup workflow. Review the Actions results for the exact restoration commit before deploying.

Recommended recovery method: clone the repository, extract this ZIP over the cloned repository root, and create a restoration branch before committing the full tree:

```sh
git switch -c restore/curioid-v0.1.620
git add -A
git commit -m "Restore CURIOID v0.1.620 source tree"
git push -u origin restore/curioid-v0.1.620
```

Then open a pull request from `restore/curioid-v0.1.620` into `main`. The complete verification workflow should run against that branch before the pull request is merged.

## Important source areas

- `index.html` — homepage, discovery catalogue, shared shell, and release identity.
- `site-runtime-current.js`, `projects-core.js`, `projects-category-*.js` — project loading and catalogue modules.
- `duo.html`, `duo-*.js` — DUO game catalogue, engines, rules, search, and peer transport.
- `spark-palace*.js` and `spark-palace.html` — Spark Palace game and persistence adapters.
- `hypnograft/` — HYPNOGRAFT workspace, modules, and its own offline worker.
- `.github/scripts/` and `.github/workflows/` — automated checks and release packaging.
- `release-audit.json` — current release metrics, findings, and explicit verification limitations.

## Release safety

The current source identity is **v0.1.620**. Repair and documentation commits should not change the public version unless a deliberate user-facing release is being prepared. When published assets change, update their Subresource Integrity values and the root/nested service-worker manifests, then run the complete release verifier. Never weaken or remove a failing integrity assertion merely to obtain a green result.

Do not commit credentials, private keys, `.env` files, browser profile data, visitor exports, or other private user data.
