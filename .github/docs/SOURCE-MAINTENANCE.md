# CURIOID source maintenance

Current website release: **v0.1.621**  
Repository: https://github.com/stelioswinters/curioid  
Published path: https://stelioswinters.com/curioid/

## How the project is published

CURIOID is a static browser project. The repository root is the published site root; the website is served under the `/curioid/` path. There is no root package manifest or required build step in the current checkout. GitHub Actions validates the source and GitHub Pages publishes it.

Keep maintenance changes small and isolated. Do not remove a file merely because it looks old: project modules, desktop experiences, game engines and offline workers are loaded lazily and may not be referenced by the homepage as a simple static string.

## Important source areas

- `index.html` — homepage, navigation, discovery catalogue, shared shell and root release identity.
- `site-runtime-current.js` — shared runtime and lazy loading of catalogue features.
- `projects-core.js`, `projects-category-*.js`, `projects-os-*.js`, `projects-styles.css` — project catalogue, categories, desktop worlds and their styling.
- `duo.html`, `duo-*.js` — DUO game catalogue, local game engines, rules and search index.
- `spark-palace.html`, `spark-palace-run-adapters.js`, `spark-wallet.js` — Spark Palace and its run/save adapters.
- `hypnograft/` — HYPNOGRAFT desktop, its nested service worker and desktop-specific modules.
- `visitor-toolbox.*`, `curioid-local-data-backup.js`, `vocal-lexicon.*` — shared visitor tools, local-data backup and language data.
- `.github/scripts/` — release verifier, browser acceptance and focused regression tests.
- `release-audit.json` — release checks, known limitations, unresolved warnings and follow-up work.

## Safe validation

The current release workflow runs:

```sh
for file in .github/scripts/*.cjs .github/scripts/*.mjs; do
  node --check "$file"
done
node --test .github/scripts/test-duo-property-rush.cjs
node .github/scripts/report-curioid-release-hashes.cjs
node .github/scripts/verify-curioid-release.mjs
```

The browser acceptance additionally installs Playwright 1.65.2 and Chromium, then runs:

```sh
node .github/scripts/test-curioid-browser.cjs
```

Use the GitHub Actions workflow as the authoritative repeatable test. A static pass is not the same as exhaustive testing of every game action, physical two-device multiplayer, human balance, keyboard/screen-reader accessibility or production edge headers.

## Release and integrity rules

The current visible site identity is **v0.1.621**. Repair-only and documentation commits should not bump it. Only a deliberate user-facing release should change the website version.

When changing published assets, update every affected integrity reference:
- HTML Subresource Integrity values for scripts, stylesheets and preloads.
- The root `service-worker-current.js` SHA-256 manifest for cached assets.
- The nested `hypnograft/sw.js` manifest for HYPNOGRAFT assets.
- HYPNOGRAFT document/module preload digests when its HTML or imported modules change.
- Release markers and metadata only when a real new website release is being made.

Run the complete verifier after changing any published file. Do not bypass a failing integrity assertion by lowering its expected count or removing a pin.

## Source backups and visitor data

The `Preserve CURIOID source snapshot` workflow creates a ZIP of the tracked working tree for each push to `main`, excluding Git metadata and local dependency folders. The workflow requests 90-day retention, but the repository currently reports a one-day artifact expiry. Treat the local ZIP as the durable copy and do not rely on the temporary GitHub artifact.

The source ZIP is a **code backup only**. It does not contain visitor browser storage, saved projects, imported files, private user data, deployment credentials or GitHub secrets. Those are not part of the public source tree.

To inspect a backup without affecting the live site:

```sh
unzip CURIOID-source-backup.zip -d curioid-source-backup
```

Restore from a backup only into a separate working folder first. Compare it with the current `main` branch, run the release verifier and browser checks, and deploy only after those checks pass.


## Live publication check — 2026-12-08

GitHub Pages successfully built and deployed v0.1.621 (main commit `c3864e0c1908d07d8138660143df4dd179ad2013`, Actions run `48121110199`). The downloaded Pages artifact matches all 96 public source files byte-for-byte. The canonical repository tree contains 114 tracked source and maintenance files, including the hidden `.github/` workflows/tests/docs and `.gitignore`. The daily delete-all-completed-runs workflow has been replaced with a manual-only, age-limited cleanup. Custom-domain delivery remains unverified: indexed captures surfaced older markers but are not proof of the current HTTP response; Cloudflare challenge/network restrictions blocked a direct check. Require the exact-head release workflow and owner-side custom-domain/header/cache verification before claiming full release acceptance.


## Canonical v0.1.621 source state — 2026-12-08

`main` is the canonical source. The public application tree matches the successful GitHub Pages build artifact exactly (96/96 files). The hidden repository maintenance tree is restored and counted within the 114-file source inventory. PR #52 is closed unmerged; do not merge its stale state. The remaining release gates are exact-head Playwright acceptance, physical device/accessibility/network testing and custom-domain delivery verification.


## Combined release candidate verification — 2026-12-10

The newest combined candidate is maintained on branch `fix/echonoise-healthcheck-source-audit-20261210`, head `57956ccf73009566eb4ce011ae71e01f13e625f8`, in draft PR #55. It descends from the current main release and includes the Doors98 work from PR #53, Food Foundry from PR #54, plus the later standalone UMBRA and Echonoise modules. Repair-only changes retain the v0.1.621 site identity; they do not bump the public release number.

Both exact-head GitHub Actions runs passed: push run [48474269529](https://github.com/stelioswinters/curioid/actions/runs/48474269529) and pull-request run [48474274431](https://github.com/stelioswinters/curioid/actions/runs/48474274431). Each passed 80 Node tests, 669 static release checks and real Playwright/Chromium catalogue and offline acceptance. The verified source archive contains 119 tracked GitHub files; its SHA-256 is `7baec2930ca9b847fbad43101b67cd8b188b322bb54feb08452fe775b116973b`.

The candidate repairs stale Echonoise Health Check source lookups, enforces the Tic-Tac-Toe stationary-grid border rule after player marks are added, and refreshes the dependent offline/SRI integrity values. The branch preview deployed successfully on Cloudflare Pages. The custom production domain, its response headers and its current cache/asset delivery remain unverified due to the Cloudflare challenge. Physical device, screen-reader and real two-device multiplayer/relay acceptance remain manual checks. Do not merge this draft PR or claim production deployment solely from branch preview and CI results.


## Echonoise Studio conversion and current combined candidate — 2026-12-10

The newest exact application candidate is `fix/echonoise-healthcheck-source-audit-20261210` at `9345d3688ac47709752100bfcc00c3b1aa682821`, in draft PR [#55](https://github.com/stelioswinters/curioid/pull/55). Production `main` remains v0.1.621 at `d20f7305972ff26100b237c70293bf4bafee7a42`; no production merge or deployment occurred.

Echonoise no longer renders a duplicate desktop/start/taskbar shell. Its on-demand module now has a top-bar Studio Navigator, the existing independent studio tool windows and a compact window/audio dock. All 12 tool/mode entries remain. The sequencer, Vocal Synth, Piano Roll, lexicon, voicebank, Songbook, Music Arcade, six existing storage identities, `echonoise-os` route, Kernel/Exchange adapter and audio disposal remain in place. The Navigator/dock browser test covers opening, minimizing and restoring Vocal Synth. A scoped CSS rule keeps Echonoise's topbar visible despite legacy shared OS-shell selectors.

Both exact-head workflows passed on `9345d3688ac47709752100bfcc00c3b1aa682821`: push [#48484080314](https://github.com/stelioswinters/curioid/actions/runs/48484080314) and PR [#48484086163](https://github.com/stelioswinters/curioid/actions/runs/48484086163). Results: 80/80 Node tests, 669 static release checks, Playwright/Chromium catalogue and offline acceptance, and 172 Health Check passes with 0 failures and 12 warnings. The verified inner source ZIP contains 125 files; SHA-256 `4204be8f8628974262455f17409a53702f16fd36cdf84dd1b05e13eccdac0bec`.

Outstanding: AURA's destination-by-destination migration, remaining product-structure requirements, Food Foundry human balance testing, physical mobile/accessibility and two-device multiplayer acceptance, performance follow-up for local diagnostics, and owner-side custom-domain/header/cache verification. The Cloudflare Pages branch preview does not prove production delivery. Keep PR #55 a draft and do not claim the master roadmap is complete.
