# CURIOID v0.1.621 repository, security and deployment audit

Date: 2026-12-08 (Europe/Athens)

## Canonical source and publication

- Canonical repository: `stelioswinters/curioid`, branch `main`.
- Current release identity: `v0.1.621`.
- Main commit at the latest verified GitHub Pages deployment: `c3864e0c1908d07d8138660143df4dd179ad2013`.
- GitHub Pages Actions run [48121110199](https://github.com/stelioswinters/curioid/actions/runs/48121110199) completed build and deployment successfully.
- The downloaded Pages artifact contains all 96 public source files byte-for-byte. The comparison found zero missing public files and zero byte mismatches; Jekyll added one generated stylesheet.
- The website source and Pages artifact are aligned to v0.1.621. The deployment workflow success certifies the GitHub Pages build/deploy process, not all visitors' custom-domain delivery.

## Confirmed repository defects corrected by this reconciliation

1. The original web upload omitted the hidden `.github/` maintenance tree and `.gitignore`. This meant the site could deploy while its release-verification, source-backup, security and regression-test infrastructure was missing from `main`. Those files are restored to the canonical branch; the full tracked source inventory is 114 files.
2. The cleanup workflow on `main` previously ran daily and deleted every completed Actions run, destroying useful verification history. It is replaced with a manual-only workflow requiring the exact phrase `DELETE COMPLETED RUNS OLDER THAN 30 DAYS`, selecting only completed runs older than 30 days, validating numeric run IDs and reporting deletion failures.
3. The README and release handover still described v0.1.620 as the deployed main release and v0.1.621 as an unmerged candidate. They are updated to identify v0.1.621 as canonical and document the Pages parity result.
4. The v0.1.621 browser test is corrected to return to the visible discovery home before clicking category cards after the 61-route sweep. The Doors98 shutdown/reboot-to-READY lifecycle is explicitly exercised. The corrected browser suite still requires a successful exact-head CI run before its acceptance gate is closed.

## Source and deterministic checks

- 80/80 JavaScript-family files passed `node --check`.
- 65/65 deterministic Node regression tests passed across five suites.
- 657/657 static release integrity assertions passed.
- ZIP CRC/integrity passed.
- Public-file parity: 96/96 source files match the downloaded GitHub Pages artifact byte-for-byte.

## Live custom-domain verification: unresolved

Search-indexed captures dated 2026-12-08 surfaced the homepage as v0.1.615 and `/index.html` as v0.1.617. These are stale indexed page captures and do not establish the current HTTP response served to visitors. Direct challenge-free retrieval from `https://stelioswinters.com/curioid/` was unavailable in this session due Cloudflare challenge/network restrictions. The current custom-domain HTML, response headers, worker bytes, referenced asset bytes, cache status and origin behavior are therefore not certified. Do not claim that every visitor receives v0.1.621 until an owner-side browser or authorized origin path verifies those exact responses.

No DNS record, Cloudflare zone rule, cache setting, response-header policy, visitor data or user browser storage was changed.

## Remaining acceptance gates

- Fresh exact-head GitHub Actions release workflow, including Playwright/Chromium catalogue, lifecycle, offline and responsive acceptance.
- Physical Android/iOS and private-browsing checks.
- Keyboard, zoom, touch and screen-reader acceptance; no full WCAG 2.2 AA conformance claim is made.
- Physical two-device DUO PeerJS signaling, TURN/relay, packet-loss, partition, reconnect and latency acceptance.
- Human balance/playtesting for DUO and Spark Palace.
- Custom-domain Cloudflare/origin response-header and cache verification.

## Recovery safety

PR #52 (`audit/live-v0.1.620-reconciliation`) is closed without merging. Its useful maintenance files are reconciled directly into the canonical `main` tree. Do not merge the old PR wholesale. The manual cleanup workflow is not scheduled and does not delete source files or visitor data. The source backup workflow runs on pushes to `main` and uploads a source ZIP plus checksum.
