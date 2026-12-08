# CURIOID v0.1.620 live deployment and repository audit

Date: 2026-12-08

## Current publication state

The canonical public source is CURIOID v0.1.620. GitHub Pages Actions run 48065827558 completed the build and deploy jobs successfully for commit d3bdbf2eee3b5086c6a1f8919d343aa8d91832d2. The downloaded `github-pages` artifact was inspected and contains the v0.1.620 release marker and current homepage tagline. All 96 deployable public source files match the artifact byte-for-byte; GitHub Pages/Jekyll adds one generated stylesheet.

The custom-domain HTML extraction at https://stelioswinters.com/curioid/ still returned the v0.1.617 release history after the Pages deployment. This may be an edge/browser cache, an alternate origin path, or delayed propagation. The available evidence does not establish which. Custom-domain response headers, worker bytes, referenced asset bytes, cache status and origin behavior remain unverified. No DNS or Cloudflare setting was changed.

## Confirmed repository inconsistencies

1. The GitHub web upload omitted hidden `.github/` maintenance files and `.gitignore`. The current `main` tree contained 98 files instead of the 114-file source snapshot. The website could still build because these files are not public assets.
2. The original cleanup workflow on `main` had a scheduled job that deleted every completed Actions run. It is replaced in the restoration branch with a manual-only, explicit-confirmation workflow limited to completed runs older than 30 days.
3. The homepage release history stopped at v0.1.617 while the visible footer and deployed Pages artifact identify v0.1.620. The v0.1.620 release note is now first in the history and the root service-worker SHA-256 pin for `index.html` is synchronized to the changed page.
4. The repository did not contain the current release-verification workflow, so future uploads could build without enforcing the 59 Node tests, static integrity checks or Chromium acceptance suite. The workflow and regression scripts are restored on the audit branch.

## Verification performed locally

- 59/59 Node regression tests passed across five test files.
- 80/80 tracked JavaScript-family files passed Node syntax checks.
- 654/654 static release-verification assertions passed.
- The Pages artifact was compared file-by-file against the public source tree: 96/96 published files matched exactly.
- The source package and SHA-256 checksum were verified before upload.

## Open acceptance gates

- Run the restored GitHub Actions release workflow against the exact restored branch; Chromium/Playwright results must be reported from that run, not inferred from static tests.
- Verify the custom domain from a normal browser and/or authoritative origin path, including HTML, service-worker update, asset hashes, response headers and cache behavior.
- Exercise DUO across two physical devices and real peer/signaling/network interruption paths.
- Complete keyboard, touch, zoom, screen-reader and physical Android/iOS checks.
- Do not claim full WCAG conformance or universal game correctness from the current static test set.

## Recovery and change safety

The uploaded `main` head is preserved on `backup/main-before-live-audit-2026-12-08`. Repairs are prepared on `audit/live-v0.1.620-reconciliation` and should be merged only after its release-verification workflow succeeds. The cleanup workflow change is intentionally conservative and does not delete any visitor data or source files.


## Additional runtime integrity finding — 2026-12-08

The restored Chromium Health Check initially found a runtime integrity mismatch: `SHARED_PREFETCH_ASSETS` had a stale `projects-styles.css` SHA-256. The actual stylesheet hash was `e9f3e22679598d42919466e54f5f947b59b8909a982d3c19e939ddb6d23e3361`, already correctly declared by the stylesheet loader and root service-worker manifest. Corrected the prefetch hash and synchronized homepage runtime URL/SRI plus the root worker's homepage hash using actual GitHub Actions digest output. Added a Node regression and static release assertions to cross-check shared prefetch entries against the service-worker manifest. These changes are on the audit branch; the final Chromium run remains a merge gate.
