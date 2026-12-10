# CURIOID

**Release candidate: v0.1.622**  
**Production release: v0.1.621**  
**Experimental browser games, music, art and creative tools.**

CURIOID is a static browser-based creative playground. This repository's `main` branch remains the canonical production source. The current combined candidate is maintained separately until its exact-head checks and owner-side release gates are complete. The website is published from the repository root under `/curioid/`.

## Current release and publication

- **Current combined candidate:** `v0.1.622` on `fix/echonoise-healthcheck-source-audit-20261210`.
- **Review:** draft, open and unmerged [PR #55](https://github.com/stelioswinters/curioid/pull/55).
- **Production:** `main` remains `v0.1.621` at `d20f7305972ff26100b237c70293bf4bafee7a42`. The candidate has not been merged or deployed to production.
- **Latest candidate scope:** native Doors98 recovery/hit-testing fixes; Food Foundry Discovery Lab and seeded six-service Expedition; standalone lazy UMBRA, Aether and Echonoise modules; Echonoise Studio Navigator and window/audio dock; refreshed SRI and offline integrity records.
- **Latest previously verified Pages baseline:** run [48121110199](https://github.com/stelioswinters/curioid/actions/runs/48121110199), commit `c3864e0c1908d07d8138660143df4dd179ad2013`. This is a historical production baseline, not evidence that v0.1.622 is deployed.
- **Source tree:** 119 tracked files, including `.github/` workflows, tests, release verification, data inventory, security/runbook documentation and `.gitignore`.
- **Combined review rule:** PR #55 contains the recoverable Doors98 and Food Foundry work proposed in PRs #53 and #54. PRs #53 and #54 have now been closed as superseded, not merged, after verifying their complete feature heads are ancestors of PR #55. Their commits remain preserved in the candidate history.

### Custom-domain verification remains open

The previous v0.1.621 Pages build is a historical production baseline and does **not** certify the v0.1.622 candidate or the separate custom-domain delivery path. Automated production probes continue to encounter the Cloudflare challenge, so this repository cannot currently confirm the custom-domain HTML, service worker, asset bytes, cache behavior or response headers. Older indexed captures are not proof of the current HTTP response. Do not claim custom-domain parity until it is verified from a normal owner-side browser or authorized origin path. No DNS, Cloudflare zone, cache or response-header setting has been changed here.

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

The release workflow also installs Playwright and Chromium and runs the catalogue, lifecycle, offline and responsive browser-acceptance suite. On exact candidate commit `ca44d6b853479c18dc29beaa36b708f323c23e63`, both [push run #48524222184](https://github.com/stelioswinters/curioid/actions/runs/48524222184) and [PR run #48524231661](https://github.com/stelioswinters/curioid/actions/runs/48524231661) passed. Browser acceptance covered all 61 registered project routes and 15 direct-link workspace aliases; offline reload passed across seven categories, with zero first-party HTTP failures. A successful automated suite is not proof of exhaustive human interaction coverage, physical-device behavior or production CDN delivery.

The current exact candidate has passed:

- 83/83 tracked JavaScript-family syntax checks.
- 81/81 deterministic Node regression cases across five suites.
- 669/669 static release-integrity assertions.
- Exact-head v0.1.622 verification passed: 81/81 Node cases, 669/669 static release assertions, full Playwright/Chromium catalogue and offline acceptance, and Health Check 172 passed / 0 failures / 12 warnings. The warnings are documented diagnostics, not test failures or representative field-device metrics.

The combined v0.1.622 candidate includes the verified Doors98 body-level native overlay and hit-testing repair, Food Foundry's deterministic Expedition slice, standalone lazy UMBRA/Aether/Echonoise modules, the focused Echonoise Studio Navigator/dock, and the Tic-Tac-Toe grid specificity repair. The exact-head `.622` Playwright/Chromium and offline run is required before browser acceptance is called complete. Physical-device and human acceptance remain separate gates.

## Repository and release safety

- `main` remains the canonical production branch at v0.1.621. The combined v0.1.622 candidate is on `fix/echonoise-healthcheck-source-audit-20261210` in draft PR #55; it is not merged or deployed. Its active HTML markers, Curioids build metadata, root worker and nested HYPNOGRAFT page marker identify `v0.1.622`.
- PR #55 supersedes the older stacked PRs #53 and #54. Do not merge #53 or #54 separately on top of #55; their relevant Doors98 and Food Foundry work is already included.
- Older DREAMFORGER native-OS and community-chat branches remain independent/divergent workstreams; they are preserved, not wholesale merged into the static website candidate. Daily Spark is already included in the candidate.
- The Actions cleanup workflow is **manual only**, requires the exact phrase `DELETE COMPLETED RUNS OLDER THAN 30 DAYS`, and only targets completed runs older than 30 days. It does not run on a schedule.
- The verification workflow creates the complete GitHub-source snapshot and website source ZIP with SHA-256 checksums for a verified candidate.
- Never commit credentials, private keys, `.env` files, browser profile data, visitor exports or other private user data.
- The source ZIP is a source snapshot, not a Git repository. It excludes `.git/`, local dependencies, caches, build outputs and visitor browser data.

## Important source areas

- `index.html` — homepage, discovery catalogue, shared shell and release identity.
- `site-runtime-current.js`, `projects-core.js`, `projects-category-*.js` — project loading and catalogue modules.
- `duo.html`, `duo-*.js` — DUO game catalogue, engines, rules, search and peer transport.
- `spark-palace*.js` and `spark-palace.html` — Spark Palace game and persistence adapters.
- `hypnograft/` — HYPNOGRAFT workspace, modules and its separate offline worker.
- `.github/scripts/` and `.github/workflows/` — automated checks, release verification, backups and maintenance safeguards.
- `release-audit.json` — current release metrics, exact candidate/production distinction, findings and explicit verification limitations.
- `.github/DEVELOPMENT-HANDOVER.md` — the single canonical running checkpoint for interrupted or resumed development.

## Release-integrity rules

When changing published assets, update every affected Subresource Integrity value, the root `service-worker-current.js` SHA-256 manifest, the nested `hypnograft/sw.js` manifest, and relevant release markers. Run the complete verifier after changing any published file. Never weaken or remove a failing integrity assertion to obtain a green result.


## Repository hygiene

- One active candidate branch and one active combined review are maintained for the browser website: v0.1.622 / PR #55.
- Superseded PRs #53 and #54 are closed; their code remains in PR #55's ancestry. Do not merge them separately.
- The single live implementation checkpoint is `.github/DEVELOPMENT-HANDOVER.md`. The single master scope/continuation document is the Library file `CURIOID_MASTER_DEVELOPMENT_AND_EXECUTION_HANDBOOK.txt`.
- Keep unique backups and historical release/tag records. Remove duplicate candidate archives only after the current verified source archive is retained.
