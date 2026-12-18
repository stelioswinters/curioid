# CURIOID

**Legacy website source line:** v0.1.x (last documented release marker: `v0.1.621`)  
**Current rebuild:** CURIOID 2.1 in `v2/`, reviewed in [PR #56](https://github.com/stelioswinters/curioid/pull/56)  
**Games, creative studios, useful browser tools, music and curious experiments.**

This README describes the preserved root-level legacy website and its compatibility routes. The CURIOID 2.1 migration is a separate static Astro project in `v2/`; use [the 2.1 README](v2/README.md), [completion status](v2/docs/COMPLETION-STATUS.md), [roadmap](ROADMAP.txt) and [development handover](.github/DEVELOPMENT-HANDOVER.md) for active implementation and remaining acceptance.

## Current GitHub and release boundary

- Active 2.1 candidate branch: `rebuild/curioid-2.0-foundation`.
- PR [#56](https://github.com/stelioswinters/curioid/pull/56) remains open and unmerged. Its 17 December 2026 code head `34f8d601d2eeb31b2c85c5aed666b3de70b3e55e` passed both exact-head 76-step push and pull-request workflows ([push]( https://github.com/stelioswinters/curioid/actions/runs/50091362863 ), [PR]( https://github.com/stelioswinters/curioid/actions/runs/50091380831 )).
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

## Archived legacy release notes

The root-level source and its v0.1.x release notes are retained for route compatibility and migration provenance. Historical v0.1.625 ZIP measurements, PR #55 instructions and the older v0.1.621 deployment marker are not instructions for CURIOID 2.1 and must not be used as evidence that the current rebuild is deployed.

## Active CURIOID 2.1 candidate

- Implementation: [`v2/`](v2/README.md).
- Current completion matrix: [`v2/docs/COMPLETION-STATUS.md`](v2/docs/COMPLETION-STATUS.md).
- Current roadmap: [`ROADMAP.txt`](ROADMAP.txt).
- Current handover: [`.github/DEVELOPMENT-HANDOVER.md`](.github/DEVELOPMENT-HANDOVER.md).
- Physical, human, owner and release gates: [`.github/docs/RELEASE-ACCEPTANCE-MATRIX.md`](.github/docs/RELEASE-ACCEPTANCE-MATRIX.md).
- Active review: [PR #56](https://github.com/stelioswinters/curioid/pull/56), branch `rebuild/curioid-2.0-foundation`.
- Current accepted code head: `34f8d601d2eeb31b2c85c5aed666b3de70b3e55e`; [push 76/76](https://github.com/stelioswinters/curioid/actions/runs/50091362863) and [pull request 76/76](https://github.com/stelioswinters/curioid/actions/runs/50091380831) both passed. The run uploaded the combined static release and responsive comparison artifacts to GitHub Actions.
- The current `main` ref is `8f141263aebb0f1571b0f8c90673138dd288fad3`, whose tree is the canonical empty-tree SHA `4b825dc642cb6eb9a060e54bf8d69288fbee4904`. Reconcile production/recovery source before merge. Do not merge or deploy without explicit owner authorization.

## Run the 2.1 project locally

Use the current build, check and preview instructions in [`v2/README.md`](v2/README.md). The root README describes the preserved legacy source only; it is not the build guide for the Astro rebuild.
