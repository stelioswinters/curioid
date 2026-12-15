# CURIOID 2.1 release candidate

This is the CURIOID 2.1 static-site rebuild candidate. Its working source is maintained on the dedicated rebuild branch and reviewed in PR #56. The existing root website and protected recovery snapshot remain the recovery/production baseline until release authorization.

## Local development

Requirements: Node.js 22.23.4 or newer and npm. The Node version matches the engine requirement reported by the pinned Astro 7.4.14 package.

```sh
cd v2
npm ci
npm run check
npm run dev
```

Create the static output with `npm run build`, then review it with `npm run preview`.

The site is configured for the existing `/curioid/` path and static hosting. It does not require a server runtime after build.

**Current catalogue:** 57 primary experiences in six categories, 15 nested workspace modes, 20 Games entries and 56 dedicated 2.1 routes. Sandbox is the one intentionally hosted primary experience inside Doors98. Nine user-supplied standalone games are registered with stable IDs; their original compatibility destinations and local save owners remain preserved.

**Release status:** candidate only; PR [#56](https://github.com/stelioswinters/curioid/pull/56) is open and unmerged. The latest full acceptance baseline is `4da5c087ccff1abe0391847e5517a96a72ee8f31`: [push workflow](https://github.com/stelioswinters/curioid/actions/runs/49482029671) and [PR workflow](https://github.com/stelioswinters/curioid/actions/runs/49482032735) both succeeded on that exact head. The branch preview deployed successfully at https://rebuild-curioid-2-0-foundati.curioid.pages.dev; this is not production. Device/human acceptance, remaining app parity, storage-owner inventory, security, rollback and release authorization remain separate.

## Current migration bridge

- One registry supplies all six discovery categories, 57 primary experience IDs and 15 nested workspace modes.
- Stable legacy IDs remain intact. Dedicated top-level pages such as Espen Pro and THROAT keep their existing document paths.
- Cross-discovery is metadata on the primary record. It does not duplicate an app or its storage owner.
- Sandbox remains a hosted Doors98 builder, not another full desktop shell.
- Original experiences continue to open from the existing edition until their 2.1 implementation passes acceptance.

## Foundation implemented

- Static Astro shell with the original near-black and acid-lime CURIOID visual language, left-hand collection navigation and compact top bar.
- Homepage flow preserving the hero, featured discovery, intent choices, time picks, connected workshops, Strange Discoveries, catalogue and links to the existing personal tools.
- Homepage starts in Basic mode. It keeps the hero, featured carousel, intent choices and quick starts visible. The full 57-card catalogue, connected workshops, five-world story gallery, personal tools and migration detail appear in Expert mode. Search, intent cards and category shortcuts open Advanced mode automatically. All experiences remain reachable without presenting the full collection at once.
- Basic mode includes a compact Expert-mode prompt and direct Field Notes and saved-project shortcuts. The six connected creative workshops use native expandable cards when Advanced mode is open.
- Sixteen featured experiences in four four-card turns. The previous/next controls move by four, tablet displays two at once and phone displays one or two with native horizontal swipe within the same four-item turn.
- Search across primary experiences and their nested-mode names, six category filters and functional intent-to-category navigation.
- App manifest/context/lifecycle contracts plus a small host that blocks duplicate mounts, supports pause/resume/save, aborts on disposal and cleans resources in reverse registration order.
- Source-derived inventory report, registry assertions and app-host lifecycle tests.

The candidate remains isolated from main and production. Its Cloudflare branch preview has deployed successfully; no production cutover has occurred. Automated acceptance uses synthetic browser profiles, not real visitor data. Migration code reads only exact allowlisted legacy inputs and keeps original source records read-only; migrated records are written to app-owned namespaces.

## Responsive visual capture

`npm run capture:visual` captures the protected main-source snapshot and the built 2.1 preview at 1440×900, 1280×800, 820×1180 and 390×844. It records layout metrics and checks the Basic default, Advanced catalogue reveal, expandable workshops, four-card carousel grouping, responsive visible-card counts, horizontal overflow, group navigation, category filtering and Espen Pro search. `npm run check:homepage-browser` separately exercises the mode switch, search, category shortcuts and workshop keyboard behavior on desktop and phone. CI uploads paired screenshots and metrics as a run artifact. The comparison remains pending when the source homepage cannot be captured, and the workflow never substitutes a mock source screenshot.

## Responsive visual comparison

The foundation workflow checks out the protected source snapshot at `4fb229efa31144272f51c03135b5de3475507421` into `legacy-reference/`, serves it at `/curioid/`, and captures it beside the exact-head 2.1 preview at desktop, laptop, tablet and phone sizes. The checkout directory is explicitly excluded by the combined-release assembler, so it cannot enter the deployable output. The current custom-domain URL is probed separately because CI browser requests to it may be denied.


## First migrated app pilot: One-Button Ritual

One-Button Ritual is the first 2.0 app pilot. It has a dedicated route at
`/curioid/apps/one-button-ritual/` and is launched directly from the canonical
Games catalogue. Its original route remains available from the app page.

The pilot demonstrates the first-party `ExperienceHost` contract, pause/resume/save/dispose
lifecycle, and an app-owned IndexedDB namespace:
`one-button-ritual/records`. Its best-chain value is migrated from the exact legacy
localStorage key `curioid-ritual-best-chain-v4` through the read-only allowlist.
The legacy key is never written, removed, or cleared. New best-chain updates use the
2.0 storage adapter and a Web Lock so simultaneous tabs cannot replace a higher record
with a lower score.

The game retains the original 50-round single-mark / dual-lock rules, accelerating
pointer and target, and tightening timing window. Rules are independently checked,
and CI exercises a real browser launch, legacy-value migration, a live timing hit,
IndexedDB persistence, reload recovery, and homepage launch routing.

This is one accepted migration pilot only after its exact-head CI and browser step pass.
It does not mean the remaining game catalogue has been migrated.


## Doors98 and Sandbox 2.0 hosted migration pilot

Doors98 is the single desktop host at `/curioid/apps/doors98/`. Sandbox is a hosted child
workspace, opened at `/curioid/apps/doors98/?workspace=sandbox-os`; it does not create
a second desktop shell. The hosted-child manifest declares `parentId: dead-interface`,
and the app host rejects hosted apps without an explicit parent identity.

The pilot gives Doors98 its own desktop-preference namespace
`dead-interface/desktop`, while Sandbox owns its documents in
`sandbox-os/workspaces`. The two records cannot overwrite one another through the
app-storage adapter. Sandbox HTML/CSS previews run in an opaque-origin iframe with
no scripts, same-origin access, external network, forms, nested frames or objects.
Workspace save, import and export are scoped to Sandbox.

Existing legacy databases `Doors98_C_Memory`, `curioid-user-desktops-v1`,
`curioid-user-worlds-v1` and `curioid-os-studio-drafts-v1` remain catalogued as
read-only migration sources. This pilot does not open, upgrade, migrate, clear or
rewrite them. The 2.0 app uses only `curioid-v2-storage-v1`.

This is a focused hosted lifecycle and storage-ownership pilot, not a claim that the
full Doors98 feature catalogue or v86 Virtual PC has been migrated. The legacy
operating-system bundle remains intact for capabilities not yet ported.


## Moth Census 2.1 migration pilot

Moth Census now has a standalone 2.1 route at `/curioid/apps/moth-census/`. The migration retains the 30-second survey, population and movement controls, all three night conditions, decoy aid, pointer and touch counting, keyboard aiming, accuracy feedback and best score. Its original localStorage score key is read-only. New scores are saved under the `moth-census` owner and `moth-census/records` namespace. The original route remains available as a compatibility fallback.


## Contact Sheet 2.1 migration

Contact Sheet has a standalone route at `/curioid/apps/contact-sheet/`. It retains multi-batch selection, up to 36 images, individual removal, clear and cancel, 2 to 6 columns, spacing and inset controls, filename labels, numbering and PNG export. Image decoding stays local, previews are capped at 480 px on the longest edge, and at most three images decode concurrently. The app does not upload or persist the original files. The original route remains available as a compatibility fallback.

## Sound Garden 2.1 migration

Sound Garden launches at `/curioid/apps/sound-garden/` with the original
stable parent ID `frequency-garden` and child IDs `listening-room`,
`orbit-choir`, and `tide-signal`. All four modes share one standalone
lifecycle-managed workspace. Existing direct child-mode URLs remain supported.

Frequency Garden preserves `curioid-frequency-garden-v2` and its original
raw-array save format. Web Locks compare-before-write, bounded validation,
conflict/read-only state, recovery export and explicit replacement are retained.
Existing blooms play when touched; tapping soil plants a new bloom. The local
pronunciation dictionary is pinned and loaded only when phrase planting is used.

Listening Room synthesizes audio locally and never requests microphone access.
Orbit Choir and Tide Signal retain separate instruments. Audio contexts and
rendering resources are disposed when modes change. Reduced motion, responsive
layout, keyboard tabs and live status labels are included.

Current application/test source: `ee38fe5de67c4b6d938439492d5edccec5947b26`.
Exact-head CI is pending. See the latest development handover for the active
workflow IDs and the precise verification status.

## STRATUM V 2.1 standalone game/instrument

STRATUM V is included as a dedicated Games catalogue entry at
`/curioid/apps/stratum-v/`, with stable ID `stratum-v`. It remains an
experimental sound/visual instrument rather than a score/level game.

The upgraded source retains its five relic voices, vowel formant interpolation,
eerie semitone scale, Morph and Shepard/Risset depth, spatial voice movement,
phase stages, Mimic, Scale Grid, Grain Freeze, hall space, master gain and
four-second tape recording/loop playback. It adds accessible canvas instructions
and application semantics, voice labels and pressed states, keyboard voice
movement/mute, responsive phone controls, visible keyboard focus, touch-safe
canvas interaction, reduced-motion pacing and lower-cost 2D rendering.

Rendering and audio now pause when the document is hidden. BFCache page
transitions suspend and resume safely; permanent page disposal aborts app-owned
listeners, cancels rendering, closes the AudioContext and releases
AudioWorklet resources. Tape data is in-memory only. The game adds no
microphone permission, remote dependency, user-data persistence or account
requirement.

A deterministic Brotli build adapter reconstructs the exact asset at
`public/games/stratum-v.html` and verifies the reviewed source checksum.

The Games inventory now contains 19 entries and the active primary catalogue
contains 56 experiences. STRATUM V is not featured and does not displace
existing featured-card turns. Exact-head browser and full CI status must be
confirmed in the latest GitHub handover before marking it verified.



STRATUM V is now a standalone 2.1 Games experience at
`/curioid/apps/stratum-v/`, stable ID `stratum-v`. It preserves its five
relic voices, vowel formants, Shepard depth, spatial controls, Grain Freeze,
hall space, Mimic, Scale Grid and in-memory tape recorder/loop. The integration
adds keyboard and screen-reader access, responsive touch controls, reduced
motion and lifecycle-managed audio/rendering. It does not persist tape data,
request microphone access or load remote runtime assets.

The active catalogue now contains 56 primary experiences and 19 Games.
STRATUM V is not featured, preserving the existing featured turns.


## Current 2.1 migration coverage

The canonical catalogue contains 56 primary experiences and 15 nested modes. **52 primary experiences now have registered 2.1 routes, including the Food Foundry private preview.** GLITCHYARD is the latest addition: all 39 original browser-native tools are available at `/curioid/apps/glitchyard/` under stable ID `devtoys`, with the original Applications and Tools route retained as a fallback.

Four primary entries still require route ownership or feature-parity decisions: DUO (full 75-game parity), Aether (standalone/hosted architecture), Espen Pro (editor parity and top-level capture permissions), and Sandbox (intentionally hosted inside Doors98). Food Foundry now has a discoverable 2.1 private preview route, with human balance and enjoyment review still required before final acceptance. THROAT retains its standalone route and shared Echonoise pronunciation owner. Sandbox must not become a second desktop.

The GLITCHYARD source-contract and Chromium browser checks are now part of the foundation CI workflow. Its route remains implemented but not accepted until both push and pull-request workflows pass on the same exact source head. Human visual, accessibility and physical-device gates remain separate.