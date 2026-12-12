# CURIOID 2.0 development handover

**Updated:** 12 December 2026  
**Repository:** https://github.com/stelioswinters/curioid  
**Active branch:** `rebuild/curioid-2.0-foundation`  
**Active PR:** https://github.com/stelioswinters/curioid/pull/56  
**Production:** untouched. Do not merge or deploy before the acceptance gates below pass.

## Current GitHub baseline

- PR #56 is the only open rebuild PR. It remains open and unmerged.
- Current code-tested branch head: `fd43ab437fc1b1ea76e0e06f844214453fbdd9ed`.
- Current `main`: empty-tree commit `3855c3527db6b5ea1d71f32cba907b728f1c86a5`.
- Preserve the last full v0.1.625 source snapshot `4fb229efa31144272f51c03135b5de3475507421` as rollback and recovery evidence. Do not merge this rebuild into the empty tree.
- Code head `fd43ab437fc1b1ea76e0e06f844214453fbdd9ed` passed both push workflow [48902927953](https://github.com/stelioswinters/curioid/actions/runs/48902927953) and PR workflow [48902934324](https://github.com/stelioswinters/curioid/actions/runs/48902934324). Both completed successfully with all 27 workflow steps. These exact-head runs include the bounded local UTAU/OpenUtau Voicebank Manager, `.oto.ini` alias mapping, lazy WAV decode and playback, recorded-sample stop/unload/reload boundary, four Music Arcade modes, legacy score preservation and app-owned score writes, plus all previous app pilots, THROAT handoff, imported games, offline/storage recovery and four-viewport captures. The browser tests use the assembled combined preview so the legacy THROAT route and shared audio assets are available.

## Accepted 2.0 foundation

- Static Astro shell and homepage preserve the familiar CURIOID visual identity and use the original `/curioid/` path.
- Canonical registry: 6 categories, 49 primary experience IDs and 15 nested workspace modes.
- Featured discovery uses four cards per desktop turn, two visible on tablet and one on phone, with readable card text and no autoplay.
- App host supports manifest checks, duplicate-mount protection, lifecycle pause/resume/save, abort and reverse-order cleanup.
- Storage foundation uses owner-scoped records, IndexedDB and OPFS support, checksummed backup, restore preview and safety-backup ordering.
- Combined static release assembly preserves the old homepage as `original.html`, installs the new 2.0 homepage at `index.html`, checks declared legacy routes and rejects unsafe collisions.
- THROAT's genuine legacy app route and Echonoise handoff are retained. The THROAT browser workflow exercises audio initialization failure/retry, pronunciation data, local recording and WAV export. MP3 remains optional and lazy-loaded.

## Accepted app migration pilots

### One-Button Ritual

- Dedicated route: `/curioid/apps/one-button-ritual/`.
- Stable ID: `one-button-ritual`.
- Uses `ExperienceHost` and the app-owned `one-button-ritual/records` store.
- Reads the legacy best-chain key read-only and writes new scores only to the 2.0 owner store.
- Chromium acceptance covers gameplay, migration, IndexedDB save and reload recovery.

### Doors98 and hosted Sandbox

- Doors98 route: `/curioid/apps/doors98/`.
- Sandbox is a hosted child at `/curioid/apps/doors98/?workspace=sandbox-os`, not a second desktop shell.
- Owners are separated: `dead-interface/desktop` and `sandbox-os/workspaces`.
- The initial Sandbox builder supports HTML/CSS editing, opaque-origin no-script preview, local save/reopen, import and export.
- Chromium acceptance covers host/child identity, storage isolation, save/reload, export, pause/resume, close/reopen and unchanged legacy sources.
- Full Doors98 legacy parity remains incomplete: Rooms/Keys, the full program library, Downloads/file handles, JavaScript IDE/worker tooling and v86 Virtual PC still need capability-sized migrations.

### UMBRA Studio

- Standalone route: `/curioid/apps/umbra/`.
- Stable owner and namespace: `umbra-os` / `umbra-os/workspace`.
- Real legacy UMBRA project database and preferences are read-only migration sources. Original legacy records are never cleared or rewritten.
- The autosave pipeline now reports explicit save states, runs through a debounced callback, handles errors visibly and bounds the recovery wait.
- Static UMBRA contracts and Chromium acceptance passed in PR workflow [48844860437](https://github.com/stelioswinters/curioid/actions/runs/48844860437).
- The browser result confirms: synthetic legacy project/preferences migration, isolated app-owned save, add-layer autosave, higher stored revision, editable `.umbra` export, reload recovery with two layers, and unchanged original legacy database and preferences.


### Echonoise Studio and THROAT handoff

- Standalone Echonoise 2.0 route: `/curioid/apps/echonoise/`. Stable ID and storage owner: `echonoise-os`; namespace: `echonoise-os/workspace`; schema version: 1.
- The current standalone studio includes the five-voice, 16-step sequencer, A-D pattern banks, full song arrangement, editable Piano Roll, Songbook save/load, lyric editing, pronunciation analysis and JSON backup export. It also includes the Choir Matrix, per-voice level/pan/harmony controls, the EchoWeave effects chain, room and detuning controls, a dictionary-driven formant Vocal Synth, and the Voicebank Manager for local UTAU/OpenUtau `oto.ini` metadata plus matching WAV recordings. The four-mode Music Arcade now includes Rhythm Grid, Center Guard, Interval Ear and Chord Ear, with keyboard/touch controls, local audio, and score history in Echonoise's app-owned `arcade` record.
- Session, Songbook, Lexicon studies/imported palettes, arcade stats and theme/audio preferences are copied from exact source-verified legacy localStorage keys into separate owner records. Legacy keys remain read-only migration sources. Original values are not cleared or rewritten. Legacy Echo Cabinet and Choir patterns are included in the session recovery archive.
- Echonoise remains the sole owner of custom pronunciation overrides. The existing `apps/audio/vocal-lexicon.js` and `data/audio/vocal-lexicon-data.json` are reused lazily; the 3 MB pronunciation dataset is not duplicated in the new app bundle.
- THROAT's reader now checks the active Echonoise 2.0 session record at `echonoise-os/echonoise-os/workspace/session` first and only falls back to the original `curioid-echonoise-state-v1` key when the 2.0 record is absent. THROAT remains a read-only consumer. The Echonoise route sends the lyric to the preserved `/curioid/throat-lab.html?phrase=...` route.
- Chromium acceptance on exact code head `fd43ab437fc1b1ea76e0e06f844214453fbdd9ed` proves the previous Echonoise migration, sequencer, arrangement, Piano Roll, Songbook, Choir Matrix, EchoWeave, Vocal Synth and THROAT handoff paths; bounded `.oto.ini` import and matching WAV discovery; local WAV lazy decoding and recorded-sample playback/stop; custom alias save/reload; sample files not persisted across browser reload; all four Arcade modes; touch-lane start/stop; interval/chord answer/replay/next/finish; legacy score retention; new owner-scoped arcade score writes; and unchanged legacy Arcade localStorage.
- The migrated 2.0 studio is an accepted substantial feature slice, not full legacy parity. The legacy Echonoise route remains available while the remaining voicebank-backed Vocal Synth parity and any uncovered legacy studio workflows/settings are completed. Imported recordings remain session-local and require re-import after reload.

## Latest exact PR workflow evidence

Push workflow [48902927953](https://github.com/stelioswinters/curioid/actions/runs/48902927953) and PR workflow [48902934324](https://github.com/stelioswinters/curioid/actions/runs/48902934324) both completed successfully on exact code head `fd43ab437fc1b1ea76e0e06f844214453fbdd9ed`. Both passed all 27 workflow steps.

Accepted checks include:
- Registry and storage ownership/backup contracts.
- TypeScript checks, Astro checks and static build.
- Combined static release assembly and declared legacy route checks.
- Chromium tests for THROAT, One-Button Ritual, Doors98/Sandbox, Echonoise/THROAT and UMBRA.
- Echonoise migration, sequencer, arrangement, Piano Roll, Songbook, Choir Matrix, EchoWeave, dictionary Vocal Synth and THROAT read-only handoff.
- Voicebank Manager `.oto.ini` parsing, matched local WAV files, bounded lazy WAV decoding, recorded-sample playback/stop, alias map save/reload and non-persistence of recordings.
- Music Arcade Rhythm Grid and Center Guard gameplay, Interval Ear and Chord Ear quizzes, touch/keyboard controls, app-owned score writes and preservation of legacy `best`/`plays` records.
- Four imported games in the combined static release.
- Same-path service-worker transition and offline preservation, IndexedDB, OPFS, restore and browser restart.
- Four responsive homepage comparison captures and artifact uploads.

Push workflow artifacts:
- Combined static release: artifact `16583349113`, 8,194,043 bytes, SHA-256 `e4e36303e8e424ba1564a3ecbc9991062c78d69d42a4bdf2caa4738b4135ff71`.
- Responsive comparison: artifact `16583019532`, 8,687,612 bytes, SHA-256 `015b07617160c94a6037357daea8eb2071e1274710b5b42548f9bb407cf3554a`.

PR workflow artifacts:
- Combined static release: artifact `16584980909`, 8,194,043 bytes, SHA-256 `28b56d50aed7cdc76717f6a178704e55ab1f808cc2b57eabccf4c7dfca78864e`.
- Responsive comparison: artifact `16585145445`, 8,688,158 bytes, SHA-256 `5c4949a14454feb8a3d63b6a2d6bf063f37bc4d09baa0bfeaabf0359ff314609`.

These are short-lived Actions preview artifacts, not the final full-source GitHub ZIP and not a production release.

## Remaining work, highest priority first

1. Complete Echonoise's remaining parity: voicebank-backed Vocal Synth improvements and any remaining legacy studio workflows/settings not yet covered by the accepted browser contract. Keep voicebank recordings local-only and preserve the single pronunciation owner and THROAT read-only handoff. The bounded Voicebank Manager and all four Music Arcade modes are implemented and exact-head CI/browser accepted.
2. Migrate a representative story archive, then DUO's networking/game-state path and Espen Pro's high-load video import/edit/export workflow. Use synthetic data for migration and acceptance; do not bulk-migrate visitor data.
3. Continue Phase 5 app-family migration in blueprint order: Stories and smaller Web Experiments, Games, Digital Art, Listen, Creative Workspaces, then final Doors98/Sandbox parity.
4. Add exhaustive browser route, alias, app launch/return and feature parity across the full 49+15 inventory.
5. Complete human visual review, pixel-level comparison where appropriate, physical-device review, keyboard/screen-reader accessibility, real-device performance/memory profiling, offline/update and backup/restore acceptance.
6. Verify owner-side hosting response, custom-domain path, response headers, cache/worker behavior and rollback. The automation runner's custom-domain probe has previously returned HTTP 403, so production delivery remains unverified.
7. Only after all release gates pass, build the full GitHub-source ZIP and SHA-256 from the exact accepted commit, confirm rollback, and obtain explicit production cutover approval.

## Release boundary

Implemented, CI-verified, human-accepted, merged and deployed are separate states. The combined build and responsive comparison are preview artifacts only. The imported games, bounded Voicebank Manager, four Music Arcade modes and current Echonoise feature slice are CI/browser accepted. Full legacy app parity and wider portfolio release gates remain incomplete. Do not merge PR #56, change `main`, change hosting/DNS, purge caches, access real visitor storage or deploy the new homepage until the required gates and explicit release approval are satisfied.
