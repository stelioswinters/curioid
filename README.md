# CURIOID

**Legacy website source line:** v0.1.x (last documented release marker: `v0.1.621`)  
**Current rebuild:** CURIOID 2.1 in `v2/`, reviewed in [PR #56](https://github.com/stelioswinters/curioid/pull/56)  
**Games, creative studios, useful browser tools, music and curious experiments.**

This README describes the preserved root-level legacy website and its compatibility routes. The CURIOID 2.1 migration is a separate static Astro project in `v2/`; use [the 2.1 README](v2/README.md), [completion status](v2/docs/COMPLETION-STATUS.md), [roadmap](ROADMAP.txt) and [development handover](.github/DEVELOPMENT-HANDOVER.md) for active implementation and remaining acceptance.

## Current GitHub and release boundary

- Active 2.1 candidate branch: `rebuild/curioid-2.0-foundation`.
- PR [#56](https://github.com/stelioswinters/curioid/pull/56) remains open and unmerged. Its 17 December 2026 code head `4e84abb4c9ec0ae1a0cb86b0531000bb651db761` passed both exact-head 76-step push and pull-request workflows.
- The current `main` ref is `8f141263aebb0f1571b0f8c90673138dd288fad3`, whose tree is the canonical empty-tree SHA `4b825dc642cb6eb9a060e54bf8d69288fbee4904`. The last documented legacy release marker is historical evidence, not proof of current live delivery.
- The current public-domain delivery state has not been independently confirmed from the owner side. Do not merge PR #56 into the empty-tree checkpoint or deploy until the protected recovery source, hosting configuration and release artifact are reconciled and the owner explicitly authorizes cutover.
- Historical PR #55 and the older local v0.1.625 package are not the active 2.1 review target. Preserve their provenance; do not use their old status as current instructions.

## Source layout

```text
/                         public HTML routes, PWA manifest, root worker
/assets/                  shared frame bridge, foundation CSS and frame guards
/apps/
  audio/                  music bootstrap, D4RK L00PER and lazy lexicon loader
  creative/               Chroma Loom, GLITCHYARD and VANTA DECK
  curioids/               Curioids app and artwork
  daily-spark/            optional, evergreen Daily Idea prompt
  video/                  Espen Pro video and motion studio assets
  duo/                    DUO rules, search, peer transport and game engines
  spark-palace/            Spark Palace adapters and artwork
  tools/                  tools bootstrap and Visitor Toolbox
/data/audio/              optional Vocal Lexicon data
/runtime/
  diagnostics/            lazy Health Check module
  projects/               catalogue core, styling, categories and OS binders
  services/               shared local data, anomaly and Spark services
  site-runtime-current.js shared homepage runtime and lazy loaders
/hypnograft/              standalone HYPNOGRAFT workspace and its own worker
/.github/                 CI, release verification, tests, handover and engineering docs
```

This is organization, not a bundler migration. The site still runs directly from the repository root with no package install or production build step. Large category modules, operating-system binders, app engines, Toolbox assets and lexicon data remain demand/idle loaded.

## Espen Pro video and motion studio

- The original Espen Pro application was recovered from the user-uploaded GitHub archive `CURIOID-v0.1.564-WEBSITE-DEPLOYMENT.zip`. It is restored as a first-party route at `espen-pro.html`, with its own `apps/video/` stylesheet, motion engine and editor.
- Espen Pro is intentionally not an iframe-based project module. Screen recording and camera capture need a first-party top-level secure context; the catalogue launches it in a separate tab and the page refuses embedded use.
- The recovered motion engine exposes 60+ effects. The editor retains its multi-track timeline, animated titles, captions, video/audio/image import, screen recording, audio and WebM export, SRT export, PNG still export and JSON project save/open/relink flows.
- Media stays local to the browser. Project JSON files can be exported/imported; original media may need to be selected again when reopening a saved project. The tool does not silently upload local footage to a CURIOID server.
- The original application lacked an `ENGINE` binding even though it loaded the engine script. This integration adds an explicit `window.EspenProEngine` binding with a fail-fast guard, plus engine, route, SRI, worker, offline and browser regression coverage.

## Visitor modes and experience design

- The homepage starts in **Basic** mode. A clearly labelled Basic / Advanced switch is available in the top bar and remembers the visitor’s choice locally. The Daily Idea module is not downloaded in Basic mode; it is loaded only when Advanced is enabled. The Toolbox CSS and script load only when the Toolbox is opened. Basic hides optional site-management panels, reward/collection controls, notifications, the Toolbox shortcut, Field Notes and the optional Daily Idea card. Every project remains available through the catalogue, search and direct routes in either mode.
- **Advanced** mode reveals those optional controls without changing project availability or discarding state.
- The Games collection keeps its stable internal route ID `tiny-games` for links, saves and compatibility; its visible name is **Games**. Its catalogue now includes a broader set of board, card, party, arcade, word and experimental games, not only tiny games.
- Daily Idea picks from a local prompt library by date. It has no streak, reward, reminder, server dependency or developer-maintained daily schedule.
- Spark Palace has its own local House Chips ledger (`curioid-spark-palace-bankroll-v1`), isolated from optional CURIOID Sparks. House Chips cannot be purchased, transferred, withdrawn or exchanged for prizes.

## Performance and Health Check updates in this source

- Gravity Garden and Organic Errors now stop their animation schedulers while paused and restart them on resume.
- Organic Errors uses fewer membrane samples and a 30 FPS paint cap on coarse-pointer or low-resource devices. Desktop detail is preserved.
- The updated Health Check adds live ARIA/hidden-focus checks, responsive preference CSS coverage, per-experience template coverage, local WebRTC loopback, offline audio rendering, image/canvas export, WebGL readback and runtime resource churn.
- Fixed the invalid `OfflineAudioContext.close()` call exposed by Chromium after `startRendering()`. Offline rendering now relies on the offline context's natural completion.
- The reorganized package contains the latest Health Check module from the verified PR #55 source artifact, with its source-fetch paths adjusted to the new `runtime/` structure. The v0.1.625 local package also adds Basic/Advanced progressive disclosure, task-first utility entry points, more distinct app-specific preview art, independent Spark Palace House Chips, and the optional low-pressure Daily Idea.
- Health Check SHA/SRI, homepage runtime URL/SRI, root service-worker hashes and the machine-readable source inventory are synchronized.

## v0.1.625 delivery package

- Basic mode is the default for new visitors. The Advanced toggle reveals site-management and creator utilities; all catalogue categories, search results and direct project routes remain available in either mode. The choice is stored locally.
- The quick-start area now offers eight clear 2/5/15-minute options: a fast game, browser diagnostics, text/data cleanup, a visual puzzle, a creative-system experiment, knowledge organization, palette design and image editing. The visible category is **Games**, while the stable `tiny-games` route remains unchanged.
- Daily Spark is now an optional Daily Idea, chosen from a local evergreen prompt set with no streaks, points, notifications, server dependency or daily developer schedule. Its code loads only in Advanced mode.
- Spark Palace uses its own local House Chips ledger and practice refill. It has no exchange with sitewide Sparks; expedition Run Chits remain temporary. Existing profile/run records and legacy storage are retained.
- Project preview art is now assigned by application identity and uses distinct visual families with a smaller translucent label rather than a large black text block.
- Product copy now describes one dedicated Doors98 retro environment, Sandbox as its hosted desktop builder, and specialist studios as focused standalone experiences. The three remaining visitor-facing “Sandbox OS” labels were removed without changing route IDs.
- **Espen Pro** has been recovered from the user-uploaded `CURIOID-v0.1.564-WEBSITE-DEPLOYMENT.zip` and restored as a standalone first-party video and motion studio. Its original editor, engine, style sheet, multi-track timeline and local export workflows are retained; its launch route remains top-level because screen and camera capture need a first-party browsing context.

## Verification status

- Release v0.1.625 adds a dedicated backup-codec regression suite (legacy v1, paged v2, page/manifest tampering, cancellation, ownership, snapshot isolation and safety limits), one DUO reconnect regression, and a repeatable owner/device acceptance matrix.

- Final local v0.1.625 checks: **106/106 Node cases** across seven suites, **87/87 JavaScript-family syntax checks**, **1/1 Python maintenance-helper compile**, and **701/701 static release assertions**. All 68 first-party SRI pins, six inline CSP hashes, 70 root-worker digests and 29 nested HYPNOGRAFT digests pass. The release hash report inspected all 10 HTML documents and found zero missing inline-script CSP hashes.
- A local static-server smoke served all 10 HTML documents and the Espen Pro route plus its three core assets with **HTTP 200**. The Espen Pro focused source/engine/route tests pass **3/3**. The full Playwright suite now includes Espen Pro's top-level route, effect library, multi-track timeline, title insertion and iframe guard. It has not been run on this local tree: the Playwright package is not installed, and a direct installed-Chromium CLI navigation did not complete. Exact-head GitHub Actions/Playwright on this tree remains a release gate.
- Current remote PR #55 exact-head push workflow [#48637376404](https://github.com/stelioswinters/curioid/actions/runs/48637376404) and PR workflow [#48637392268](https://github.com/stelioswinters/curioid/actions/runs/48637392268) completed successfully on `7e517b8c`; these results apply to the older remote root-layout candidate, not this final reorganized v0.1.625 tree.
- The older remote root-layout candidate's exact code-head run on `fc785db3` passed 84/84 Node cases, 669/669 release assertions, all 61 project launches, 15 aliases, all seven categories, 48/48 offline assets, zero first-party HTTP failures and zero uncaught browser errors. Health Check reported 184 passed, 0 failures and 12 warnings. This is historical evidence, not v0.1.625 acceptance.

## Run locally

Use an HTTP server rather than opening `index.html` directly:

```sh
python -m http.server 8000
```

Open `http://localhost:8000/`. Some online DUO networking flows require external signaling and two independent devices.

Run the local checks with a current Node.js release:

```sh
for file in .github/scripts/*.cjs .github/scripts/*.mjs; do node --check "$file"; done
python -m py_compile .github/scripts/sync-local-release-integrity.py
node --test .github/scripts/test-duo-property-rush.cjs .github/scripts/test-duo-peer-auth.cjs .github/scripts/test-duo-peer-transport.cjs .github/scripts/test-espen-pro.cjs .github/scripts/test-curioid-home-layout.cjs .github/scripts/test-github-workflow-safety.cjs .github/scripts/test-curioid-local-data-backup.cjs
node .github/scripts/report-curioid-release-hashes.cjs
node .github/scripts/verify-curioid-release.mjs
```

## Release package and standalone deployment

- This is a static-site package. Deploy the contents of the ZIP at the site root (the same directory that contains `index.html`, `manifest.webmanifest`, `service-worker-current.js`, and `hypnograft/`). No npm install or build step is required for the website itself.
- Keep the root-level public routes and service-worker scope intact. The implementation is grouped under `apps/`, `runtime/` and `data/`, but page URLs remain root-relative.
- Espen Pro is served at `/curioid/espen-pro.html` and its editor files are served from `/curioid/apps/video/`.

## Release and data safeguards

- This v0.1.625 ZIP is a complete static deployment by itself: upload its contents at the hosting root. It has not yet been pushed to GitHub. To make it the reviewed GitHub candidate, apply the package to PR #55 in one coherent update and pass the exact-head CI/Playwright gate. Production remains `v0.1.621` until a reviewed release is merged and deployed.
- Preserve project IDs, page routes, workspace aliases, save formats, adapters, storage namespaces, Browser Vault backup contracts and visitor-owned data.
- A source ZIP contains code only. It does not contain browser profiles, visitor projects, imported files, credentials or GitHub secrets.
- Remaining acceptance work includes human balance/play testing, physical phone/tablet and accessibility checks, two-device DUO relay/reconnect tests, populated-profile backup/restore, field-device performance measurements and owner-side production custom-domain verification.
- Never describe CI timings as real-device benchmarks or a Pages preview as production deployment.

## Release acceptance matrix

The repeatable two-device DUO fault matrix, synthetic backup/restore fixtures, physical accessibility checks, field performance protocol, human gameplay review and production hosting parity checklist are documented in [`.github/docs/RELEASE-ACCEPTANCE-MATRIX.md`](.github/docs/RELEASE-ACCEPTANCE-MATRIX.md). Automated checks do not substitute for owner-run or physical-device acceptance.
