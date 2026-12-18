# App inventory ownership

`src/data/experiences/*.json` is the canonical primary catalogue for the 2.0 shell. `src/data/workspace-modes.json` is the canonical nested-mode registry. `src/data/categories.json` defines the six discovery categories.

The inventory is generated from the recovered v0.1.628 runtime and records every original stable ID, new primary category, special legacy document path, cross-list metadata and nested parent. The active source reconciliation records 48 retained original experiences plus nine uploaded standalone games, for 57 primary experiences, alongside 15 nested workspace modes. The current canonical route audit records 56 registered 2.1 routes for 57 primary experiences. `sandbox-os` is the sole entry without its own `v2Path` because it is intentionally hosted inside Doors98; it is not a missing migration. Retired IDs remain preserved separately for provenance and are not active catalogue entries.

## Current inventory and acceptance baseline — 17 December 2026

The live registry at code head `34f8d601` contains 57 primary experiences, 56 dedicated 2.1 routes, 15 nested workspace modes and 20 Games-category entries. Sandbox is intentionally hosted by Doors98. Doors98 separately contains 186 native 2.1 program launch paths across 14 program groups, including 27 entries in its internal Games group.

Both full current-head workflows passed 76/76: [push](https://github.com/stelioswinters/curioid/actions/runs/50087029179) and [pull request](https://github.com/stelioswinters/curioid/actions/runs/50087045884). The current workflow includes the app-specific browser journeys documented here. Older source-commit notes saying a particular suite is “pending” describe that earlier checkpoint and are superseded by this exact-head result. Human, physical-device, historical data migration and production release gates remain open.

See [the canonical completion matrix](../COMPLETION-STATUS.md) for the actual remaining work. Synthetic Virtual PC coverage now includes five boot/extra/secondary-media policy combinations and a browser-verified CD-ROM + HDD + floppy device map; real-engine boot remains open. This file records ownership and source-specific behavior; older per-app test notes below are historical and must not be used as the current overall status.

Do not rename an ID, change an old route, duplicate an experience or remove a nested mode without reviewing route compatibility, storage ownership and the source application. Category placement is discovery metadata only. Primary apps are counted once. Nested modes are counted separately.


Threshold is the sixth user-uploaded standalone game. Its stable ID is `threshold`, its primary category is Games, and its standalone 2.1 route is `/curioid/apps/threshold/`. The uploaded v3 source is preserved at `src/experiences/threshold-original.html`; its integrated app uses the Threshold-owned `threshold/workspace` profile and does not read or overwrite unrelated local data.


## Contact Sheet 2.1 migration

Contact Sheet now launches at `/curioid/apps/contact-sheet/` with the stable ID `contact-sheet`. Its local multi-batch workflow, 36-image cap, individual removal, layout controls and PNG export are preserved. No original file is modified or uploaded, and no persistent image storage is introduced. Its original route remains a compatibility fallback.


## Pale Canopy 2.1 migration

Pale Canopy is the seventh user-uploaded standalone game. Its stable ID is `pale-canopy`, its primary category is Games, its presentation role is standalone, and its route is `/curioid/apps/pale-canopy/`. The standalone engine is packaged at `public/games/pale-canopy.html` and runs inside the shared GameFrame without loading the legacy CURIOID runtime.

The original `pale_canopy_save_v10` key remains the save owner. The migration preserves progress and adds fail-closed corrupt-save recovery, pre-import and pre-reset backups, recovery export, and cross-tab conflict protection. Touch pan/pinch, keyboard harvesting, accessible skill-tree controls, hidden-tab pause, audio cleanup, capped mobile pixel ratio, bounded frame rate and reduced-motion pacing are included.

Exact-head push and pull-request workflows passed 61/61 steps on application source `a5cbc3c313069171df4381ef07c0c688ea5e2682`. Dedicated Chromium acceptance covers route/packaged asset, harvesting and persistence, import/export/reset backups, corrupt-save recovery, keyboard interactions, phone portrait/landscape and reduced-motion behavior. Human visual and physical-device review remain separate release gates.

## Sound Garden 2.1 migration

Sound Garden launches at `/curioid/apps/sound-garden/` with the original
stable parent ID `frequency-garden` and child IDs `listening-room`,
`orbit-choir`, and `tide-signal`. All four modes share one standalone
lifecycle-managed workspace. Existing direct child-mode URLs remain supported.

Frequency Garden preserves `curioid-frequency-garden-v2` and its original
raw-array save format. Web Locks compare-before-write, bounded validation,
conflict/read-only state, recovery export and explicit replacement are retained.
Listening Room synthesizes audio locally without requesting microphone access.
Orbit Choir and Tide Signal retain separate instruments. Audio contexts and
rendering resources are disposed when modes change. Reduced motion, responsive
layout, keyboard tabs and live status labels are included.

Exact application source `632bed40a1edad5e0565bd5558bb702e42f9cbb7` passed
push workflow `49168981259` and pull-request workflow `49168986844`, both
64/64 steps. Sound Garden's complete desktop/phone Chromium acceptance passed.
Human review and physical-device acceptance remain separate.

## STRATUM V 2.1 standalone game/instrument

STRATUM V is a dedicated Games entry at `/curioid/apps/stratum-v/`, stable ID
`stratum-v`. It remains an experimental sound/visual instrument, not a
score/level game. The source retains five relic voices, vowel formants, its
eerie semitone scale, Morph and Shepard/Risset depth, spatial movement, phase
stages, Mimic, Scale Grid, Grain Freeze, hall space, master gain and a
four-second tape loop. The build adapter reconstructs the exact source from
Brotli chunks and checks the reviewed SHA-256 and UTF-8 byte size.

Accessibility and lifecycle improvements include canvas instructions and
application semantics, labeled voice controls, keyboard movement/mute,
responsive phone controls, visible keyboard focus, touch-safe interaction,
reduced-motion pacing, hidden-tab pause and audio/render disposal.

Exact application source `632bed40a1edad5e0565bd5558bb702e42f9cbb7` passed
both `49168981259` and `49168986844`, each 64/64 steps. The STRATUM V
Chromium acceptance passed in both workflows. The active catalogue contains
57 primary experiences and 20 Games. STRATUM V is not featured.

## Spark Palace 2.1 standalone arcade and Daily Spark

Spark Palace retains stable ID `spark-palace`, featured status and Games
category at `/curioid/apps/spark-palace/`. Its 2.1 build preserves the
original arcade, run adapter, vault artwork, Palace wallet and shared Field
Notes service. The original source documents remain unchanged.

The parent route hosts the game in an opaque-origin script sandbox and
authenticates its MessageChannel with a 256-bit random host token. The original
House Chips, profile and expedition keys remain unchanged. The version 1
wallet schema and starting balance are preserved, and site Sparks remains
independent.

Daily Spark is an optional +100 House Chips claim once per local calendar day.
The date-scoped transaction and separate marker use the existing Palace wallet
Web Lock, verify both writes and roll back safely if persistence fails. No
streaks, reminders or daily chores are introduced. Optional discoveries still
file into the shared Field Notes registry.

The exact application source `632bed40a1edad5e0565bd5558bb702e42f9cbb7`
passed push workflow `49168981259` and pull-request workflow
`49168986844`, both 64/64 steps. Chromium acceptance passed the wallet
handshake, initial 1,000-chip balance, one +100 claim, duplicate prevention
after reload, independent site Sparks and phone layout. Human reward balance
and retention review remains open.


## HYPNOGRAFT 2.1 route

HYPNOGRAFT now launches at `/curioid/apps/hypnograft/`. Its original 30-file
workspace is packaged byte-for-byte, including the 29 release-pinned offline
assets. The original localStorage keys, both IndexedDB generations and the
nested service-worker scope are preserved. The 2.1 browser acceptance covers
the workspace views, settings, verified-copy source retention, offline reload
and phone layout. The route-specific browser suite is included in the 17 December full acceptance; see the current completion matrix for exact-head evidence.

## Pocket Universe, The Last Corridor and Unreliable Lift 2.1

These three Games now have dedicated 2.1 destinations. The original Games
category source remains unchanged and is packaged byte-for-byte. A small
adapter mounts only the three selected modules while validating the complete
ten-module legacy category registration. Pocket Universe retains its
best-time key, The Last Corridor retains its lock-protected progress and
recovery behavior, and Unreliable Lift remains session-only. Its browser suite passed in both 17 December full exact-head workflows (76/76 each); see the completion matrix for remaining non-automated gates.

## Digital Art five-app migration

Chromatic Fossils, Organic Errors, Faultline Portrait, Motion Residue and
Negative Space now have dedicated 2.1 routes. The original 55 KB category
bundle is preserved byte-for-byte, and the five selected modules use a compact
canvas lifecycle adapter with reduced-motion and visibility handling. The
filtered styles avoid shipping the full shared stylesheet. The modules do not
introduce new persistent user-data stores. Browser acceptance covers
mutation, pause/resume, drawing, inversion, PNG export and phone layouts.
The route-specific browser suite is included in the 17 December full acceptance; see the current completion matrix for exact-head evidence.



## Four parent creative studios 2.1 migration

Four previously compatibility-only parent studios now have dedicated routes:

- Color Lab: `/curioid/apps/color-alchemist/`
- Composition Studio: `/curioid/apps/layout-composer/`
- Image Lab: `/curioid/apps/texture-press/`
- Vector Workshop: `/curioid/apps/vector-mark-studio/`

All fifteen nested mode identities remain unchanged. Color Lab keeps Palette Extractor and Gradient Atlas; Composition Studio keeps Type Foundry and Poster Press; Image Lab keeps Strata Loom, Pattern Engine, Afterimage Studio, Pixel Sort Lab and Print Room; Vector Workshop keeps Shape Composer and Icon Set Studio. Each original workspace module is served from the protected creative-tools source through a scoped 2.1 host adapter.

Workspace selection continues to use the original `curioid-workspace-mode-v1:<parent-id>` preference key. Color Lab retains its original palette and ChromaForge/AURA archive owners. Image Lab reads the existing `curioid-kernel-v1` asset index and blob records without writing to that database. New Image Lab imports and thumbnails use the isolated `curioid-creative-studios-v2` store; existing legacy assets are not moved, rewritten or deleted.

The dedicated Chromium acceptance covers all four standalone routes, all fifteen nested modes, saved mode preferences, legacy image recovery, local image import, thumbnail creation, error capture and phone-width layouts. Application source commit `e9d1464834a6602df4ac80603f68bba42058652b` includes the implementation. The route-specific suite is included in the current exact-head full acceptance; see the completion matrix for run links and remaining non-automated gates.


## GLITCHYARD 2.1 migration

GLITCHYARD now has a dedicated standalone route at `/curioid/apps/glitchyard/` under its unchanged stable ID `devtoys`. The complete original 39-tool workbench is served from the protected `apps/creative/glitchyard-app.js` source, copied into the 2.1 static build without changing its implementation. Formatting, conversion, inspection, testing, generation, recipe building and local file tools remain available.

The app remains browser-local: no account, remote API, third-party CDN, uploaded input or persistent input store is introduced. Its original `applications-tools-apps.html#devtoys` route remains available as a compatibility fallback. The page has a responsive desktop layout, a compact phone navigation layout, reduced-motion handling and explicit load-error recovery.

The dedicated source contract and Chromium acceptance are wired into the foundation workflow. This migration is implemented but was exercised by the current exact-head full acceptance; human and physical-device review remain separate.
## THROAT 2.1 migration

THROAT now has a standalone `/curioid/apps/throat-lab/` route under its existing stable ID. It reuses the original controller, AudioWorklet, MP3 worker and shared pronunciation module from their protected source locations. No second dictionary, storage owner or pronunciation override store is introduced. Echonoise 2.1 now passes phrases to this route, while `throat-lab.html` remains available for older pages and bookmarks.

The new browser acceptance checks phrase handoff, shared lexicon loading, read-only Echonoise overrides and phone width. The original browser test still covers audio startup recovery, recording and WAV export.

## Food Foundry 2.1 preview route

Food Foundry is now registered in the canonical Games catalogue under its unchanged stable ID `food-alchemy`, at `/curioid/apps/food-foundry/`. The page remains visibly labelled **PRIVATE FEATURE PREVIEW** and retains the original `original.html#curioid=food-alchemy` edition link.

The route exposes the existing 141-ingredient Discovery Lab, 259 authored recipe pairs, six-service Expedition, Cookbook, Kitchen Market, Journal, Shopping List, timer, Trashcan, local preferences and portable recovery import/export. Legacy localStorage values remain read-only migration sources; new Cookbook, Expedition, preferences and restore-journal data stay inside the `food-alchemy/workspace` owner namespace.

The source-contract and Chromium browser suites exercise legacy data preservation, desktop settings, discovery, authored recipes, recipe search, trash recovery, separate Expedition rewards, backup validation, interrupted-restore recovery and phone layout. The remaining release gate is human balance and enjoyment playtesting. Route registration is not a declaration of final release acceptance.
## Route coverage and ownership — 14 December 2026

The current canonical registry contains 57 primary experiences, 20 Games entries and 15 nested workspace modes. Fifty-six primary experiences have dedicated 2.1 routes. The only primary entry without a standalone `v2Path` is `sandbox-os`, intentionally hosted within Doors98 at `/curioid/apps/doors98/?workspace=sandbox-os`. Do not create a second desktop shell for Sandbox.

DUO now has its own 2.1 route at `/curioid/apps/duo/` and retains all 78 games from the protected source. The 2.1 build packages the original first-party modules and keeps `duo.html` as a compatibility route. The exact-head Chromium suite passes the 78-game rules audit, per-eligible-game post-action snapshot/saved-match round-trips, malformed-state rejection, save/reload/resume fixtures, online-session synthetic reconnect and phone layout. Real two-device invitation/gameplay/reconnect on adverse networks and the full legacy per-game schema mapping remain open.

Food Foundry (`food-alchemy`), Aether (`aether-os`), Espen Pro (`espen-pro`), THROAT (`throat-lab`) and GLITCHYARD/DevToys (`devtoys`) have registered 2.1 catalogue destinations. Route registration does not by itself mean final product acceptance: Food Foundry still needs human balance/enjoyment review, and Espen Pro still needs physical camera/screen-capture permission review.

The active catalogue retains 48 of the recovered v0.1.628 original experiences and nine user-supplied standalone games. Aura Workbench is deliberately retired from the active catalogue by user direction; its source identity and provenance remain archived. The original catalogue IDs and nested workspace-mode identities are preserved.

The 2.1 storage layer is a read-only legacy preflight and owner-isolated workspace foundation, not a universal 1.0 data migration runner. The 15 December source-owner reconciliation adds exact shared/site, Doors98, Creative Tools, Food Foundry, Curioids and Visitor Toolbox localStorage keys; bounded desktop and local-service key families; and an explicit Doors98 non-portable `handles` store boundary. The exact Toolbox storage keys replace a previously mistaken Web Locks-name entry. Remaining gaps include all DUO game-specific keys, dynamic databases inside extension packages, a complete per-app OPFS inventory, Blob/file-handle boundaries, app-specific versioned transforms/read-back, and an exhaustive reconciliation of every localStorage key. Browser-bound handles and trust grants need user-driven reconnection/re-authorization rather than blind copying. The old source remains available as a compatibility fallback until each feature family passes its own parity and data-ownership acceptance.


## Stillwater 2.1 standalone game

Stillwater is the ninth user-supplied standalone game. Its stable ID is `stillwater`, its primary category is Games, and its route is `/curioid/apps/stillwater/`. The standalone HTML remains in `public/games/stillwater.html` and is launched through the shared GameFrame host. The original `stillwater_archive_v1` seed-specific/global score owner is preserved. Its 2.1 quality pass tunes the opening clock, pulse tolerance, bounded charge and time rewards, and moves restart/performance diagnostics into collapsed options. Stillwater remains discoverable in the full catalogue but is not part of the featured carousel.


## Historical exact-head acceptance — 14 December 2026 (superseded)

Push workflow [49428263149](https://github.com/stelioswinters/curioid/actions/runs/49428263149)
and pull-request workflow [49428273308](https://github.com/stelioswinters/curioid/actions/runs/49428273308)
passed 76/76 steps on source head
`315b969c67d3cf1fa03c1e934a53f04d780e7253`. DUO coverage now includes all-eligible
post-action save-envelope import, real page reload/resume and exact snapshot /
action-count checks, alongside preference migration, backup/restore and
malformed legacy-profile recovery. The combined static release and
four-viewport visual comparison are temporary Actions artifacts. These checks
do not replace physical-device, human, complete legacy-data migration,
independent security, rollback or production authorization.


## Storage ownership reconciliation — 15 December 2026

The read-only inventory now pins newly discovered persistence keys to their
legacy owners (shared Kernel/site runtime, Doors98, Creative Tools, Food
Foundry, Curioids and Visitor Toolbox). It also adds three caller-supplied,
bounded key families for per-experience desktop preferences and local-service
records/tombstones. The Visitor Toolbox lock name is no longer misidentified as
a stored value; its five actual note/task/ticket/draft/bookmark keys are listed.

Doors98' version-2 C: database records the historical `handles` store
separately as non-portable browser capability data. The reader rejects that
store, while preserving the explicit read-only access to the approved
`items` and `restoreJournal` stores.

This is inventory/preflight work only. It does not enable automatic migration
or change any legacy app's active write owner. OPFS generations, Blob/file
boundaries, remaining dynamic databases, app-specific transforms and
destination read-back fixtures remain release blockers.


## Storage source-owner reconciliation — batch 2

Shared Kernel now explicitly catalogs its local audit summaries, imported
Connect manifest metadata and sandbox discovery progress. Three retired
shared clipboard/desktop keys are retained because the full-system backup
source still identifies them as user-owned recovery values. Doors98' app
records, companion history, editor drafts, utility logs, archive/clipboard
content, legacy layout generations and high-score records are also source
pinned.

Three additional exact-key families are bounded: installed declarative
package data by validated package ID, the four built-in Language Studio draft
languages, and the bounded source-only draft suffix. No family enumerates
localStorage.

Permission-bearing state is expressly excluded: Connect provider grants,
field permissions, epoch/revocation state and Doors98 trusted publisher
registrations cannot be copied as ordinary app data. Restore/import journals
and Web Locks names are also excluded.

The binary audit now distinguishes legacy Aether's `aether-assets-v1/*.bin`
from the 2.1 content-addressed `curioid-v2-assets` root and records Espen
Pro's 256 MiB media bound. Browser-bound handles remain reconnect-only;
content Blob/byte data requires owner-preserving integrity read-back. App
transforms and destination read-back fixtures are not yet a release gate.


## Binary and browser-capability inspection — batch 3

The storage reader now classifies owner-supplied structured-clone values before
a transform. Blob/File and byte-view values are surfaced as binary payloads
that require the owner-specific asset transfer path. Nested
FileSystemFileHandle / FileSystemDirectoryHandle references are reported as
non-portable capabilities; scanning does not request permissions or open
browser resources. Accessors or bounded-scan truncation fail closed.

The storage verification suite exercises nested Map/Set/array/object paths,
binary byte lengths and MIME, getter avoidance, handle non-invocation, depth
limits, and a Blob/File/typed-view/DataView backup → restore → byte/hash
read-back cycle. These tests do not activate migration or change source data.


## Binary and browser-capability inspection — batch 3

The storage reader now classifies owner-supplied structured-clone values before
a transform. Blob/File and byte-view values are surfaced as binary payloads
that require the owner-specific asset transfer path. Nested
FileSystemFileHandle / FileSystemDirectoryHandle references are reported as
non-portable capabilities; scanning does not request permissions or open
browser resources. Accessors or bounded-scan truncation fail closed.

The storage verification suite exercises nested Map/Set/array/object paths,
binary byte lengths and MIME, getter avoidance, handle non-invocation, depth
limits, and a Blob/File/typed-view/DataView backup → restore → byte/hash
read-back cycle. These tests do not activate migration or change source data.


## Current 2.1 app saves and destination storage — batch 4

The current 2.1 source inventory now covers Sound Garden, Liminal Vault,
Pale Canopy (including its primary save and recovery backup), Quiet Wing,
Resonance, Stillwater and Until 05:59 exact save keys, plus the per-experience
Creative Studios workspace-mode preference. Sound Garden's similarly named
Web Locks string is intentionally excluded from data reads.

Creative Studios `curioid-creative-studios-v2` is documented as a current
2.1 destination database (`artifacts` plus `bySource`/`byCreated`
indexes), not an input migration database. Its source contract prevents it
from being accidentally added to the legacy reader.
