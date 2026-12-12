# CURIOID 2.0 development handover

**Updated:** 12 December 2026, 01:02 UTC  
**Repository:** https://github.com/stelioswinters/curioid  
**Active branch:** `rebuild/curioid-2.0-foundation`  
**Active PR:** https://github.com/stelioswinters/curioid/pull/56  
**Production:** untouched. Do not merge or deploy before the acceptance gates below pass.

## Current GitHub baseline

- PR #56 is the only open rebuild PR. It remains open and unmerged.
- Current code-tested branch head: `10eac42cb6ef726cbe8a849241824927831bc251`.
- Current `main`: empty-tree commit `3855c3527db6b5ea1d71f32cba907b728f1c86a5`.
- Preserve the last full v0.1.625 source snapshot `4fb229efa31144272f51c03135b5de3475507421` as rollback and recovery evidence. Do not merge this rebuild into the empty tree.
- Code head `10eac42cb6ef726cbe8a849241824927831bc251` passed both push workflow [48909621248](https://github.com/stelioswinters/curioid/actions/runs/48909621248) and PR workflow [48909626943](https://github.com/stelioswinters/curioid/actions/runs/48909626943). Both completed successfully with all 27 workflow steps. In addition to the prior accepted app pilots, Voicebank Manager and four Music Arcade modes, these exact-head runs verify stress-aware phoneme allocation, phrase and punctuation timing, local synthetic vowel and consonant fallback for missing/damaged bank aliases, VCV context across syllables, `oto.ini` preutterance/overlap handling, recorded WAV playback, voice stop/cleanup, THROAT read-only handoff, imported games, offline/storage recovery and four-viewport captures.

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
- The current standalone studio includes the five-voice, 16-step sequencer, A-D pattern banks, full song arrangement, editable Piano Roll, Songbook save/load, lyric editing, pronunciation analysis and JSON backup export. It also includes the Choir Matrix, per-voice level/pan/harmony controls, the EchoWeave effects chain, room and detuning controls, a dictionary-driven formant and consonant Vocal Synth, and the Voicebank Manager for local UTAU/OpenUtau `oto.ini` metadata plus matching WAV recordings. The recorded singer uses stress-aware phoneme durations, phrase/cadence timing, cross-syllable VCV alias context, diphthong-aware vowels, local phonetic fallbacks for missing or damaged aliases and `oto.ini` timing metadata. The four-mode Music Arcade includes Rhythm Grid, Center Guard, Interval Ear and Chord Ear.
- Session, Songbook, Lexicon studies/imported palettes, arcade stats and theme/audio preferences are copied from exact source-verified legacy localStorage keys into separate owner records. Legacy keys remain read-only migration sources. Original values are not cleared or rewritten. Legacy Echo Cabinet and Choir patterns are included in the session recovery archive.
- Echonoise remains the sole owner of custom pronunciation overrides. The existing `apps/audio/vocal-lexicon.js` and `data/audio/vocal-lexicon-data.json` are reused lazily; the 3 MB pronunciation dataset is not duplicated in the new app bundle.
- THROAT's reader now checks the active Echonoise 2.0 session record at `echonoise-os/echonoise-os/workspace/session` first and only falls back to the original `curioid-echonoise-state-v1` key when the 2.0 record is absent. THROAT remains a read-only consumer. The Echonoise route sends the lyric to the preserved `/curioid/throat-lab.html?phrase=...` route.
- Chromium acceptance on exact code head `10eac42cb6ef726cbe8a849241824927831bc251` covers all previous Echonoise migration, sequencer, arrangement, Piano Roll, Songbook, Choir Matrix, EchoWeave, THROAT handoff, voicebank import, alias save/reload and four Arcade mode cases. The new singer checks verify punctuation-based phrase boundaries and ordered start times, stress/class-based phoneme timing, recorded sample playback, missing-alias phonetic fallback rather than MIDI placeholders, fallback vowel formants/diphthongs, fallback consonant synthesis, cross-syllable contextual alias state and cleanup through the existing audio-node lifecycle. `oto.ini` preutterance, overlap and sample playback rate are retained. The THROAT handoff retains the punctuated lyric and remains read-only.
- The migrated 2.0 studio is an accepted substantial feature slice, not full legacy parity. The Voicebank Manager, four Music Arcade modes and current recorded/formant Vocal Synth paths are implemented and exact-head CI/browser accepted. The legacy Echonoise route remains available while any uncovered legacy studio workflows/settings and broader legacy parity are completed. Imported recordings remain session-local and require re-import after reload.

## Latest exact PR workflow evidence

Push workflow [48909621248](https://github.com/stelioswinters/curioid/actions/runs/48909621248) and PR workflow [48909626943](https://github.com/stelioswinters/curioid/actions/runs/48909626943) both completed successfully on exact code head `10eac42cb6ef726cbe8a849241824927831bc251`. Both passed all 27 workflow steps.

Accepted checks include:
- Registry and storage ownership/backup contracts, TypeScript, Astro checks and static build.
- Combined static release assembly and declared legacy route checks.
- Chromium tests for THROAT, One-Button Ritual, Doors98/Sandbox, Echonoise/THROAT, UMBRA and all four imported games.
- Echonoise session migration, sequencer, arrangement, Piano Roll, Songbook, Choir Matrix, EchoWeave, shared dictionary, voicebank import, alias persistence and THROAT read-only handoff.
- Voicebank Vocal Synth: stress/class-aware phoneme duration, punctuation/phrase timing, VCV context across syllables, oto.ini preutterance/overlap and vowel looping, recorded-sample playback, local vowel/consonant fallbacks for missing/damaged aliases, stop and resource cleanup.
- Music Arcade Rhythm Grid and Center Guard gameplay, Interval Ear and Chord Ear quizzes, touch/keyboard controls, app-owned score writes and preservation of legacy `best`/`plays` records.
- Same-path service-worker transition and offline preservation, IndexedDB, OPFS, restore and browser restart.
- Four responsive homepage comparison captures and artifact uploads.

Push workflow artifacts:
- Combined static release: artifact `16588632335`, 8,196,973 bytes, SHA-256 `c7404f72c543165d5e38679679e27dce33fb36fc1afb88780818ab8105225bf3`.
- Responsive comparison: artifact `16588701989`, 8,688,657 bytes, SHA-256 `8f1a74afb2a6189777de1ee2e36622ed8fc08fc1be3a999d44b68a26a0e6e7df`.

PR workflow artifacts:
- Combined static release: artifact `16588571474`, 8,196,973 bytes, SHA-256 `19a9441ecb11ae69c3254a984c07a3ee9cc5b83df1326c87d5bbcc7036551ff3`.
- Responsive comparison: artifact `16587664259`, 8,687,867 bytes, SHA-256 `9edbe6bf344c0cc6c3089835ea1038d8ed71d50b115fd68098f5b6deeaa30fb6`.

These are temporary Actions preview artifacts, not the final full-source GitHub ZIP and not a production release.

## Remaining work, highest priority first

1. Migrate a representative Story Archive as the next app pilot. Recover its original story collection, stable IDs/routes, read/write storage keys, project state and asset references. Preserve each world's writing and distinctive presentation. Build the owner-scoped migration using synthetic legacy fixtures only, retain old sources read-only, and add route/launch/save/reload/export/recovery browser acceptance.
2. Continue with DUO networking/game-state, followed by Espen Pro high-load video import/edit/export. Reconcile recovered Espen Pro source before claiming parity. Use synthetic data for migration and acceptance; do not bulk-migrate visitor data.
3. Continue Phase 5 app-family migration in blueprint order: Stories and smaller Web Experiments, Games, Digital Art, Listen, Creative Workspaces, then final Doors98/Sandbox parity.
4. Add exhaustive browser route, alias, app launch/return and feature parity across the full 49+15 inventory.
5. Complete human visual review, pixel-level comparison where appropriate, physical-device review, keyboard/screen-reader accessibility, real-device performance/memory profiling, offline/update and backup/restore acceptance.
6. Verify owner-side hosting response, custom-domain path, response headers, cache/worker behavior and rollback. The automation runner's custom-domain probe has previously returned HTTP 403, so production delivery remains unverified.
7. Only after all release gates pass, build the full GitHub-source ZIP and SHA-256 from the exact accepted commit, confirm rollback, and obtain explicit production cutover approval.

## Release boundary

Implemented, CI-verified, human-accepted, merged and deployed are separate states. The combined build and responsive comparison are preview artifacts only. The imported games, bounded Voicebank Manager, four Music Arcade modes and Vocal Synth parity batch described above are CI/browser accepted. The Story Archive and wider portfolio migration/release gates remain incomplete. Do not merge PR #56, change `main`, change hosting/DNS, purge caches, access real visitor storage or deploy the new homepage until the required gates and explicit release approval are satisfied.
