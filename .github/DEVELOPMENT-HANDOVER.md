# CURIOID 2.0 development handover

**Updated:** 11 December 2026 18:58 UTC  
**Repository:** https://github.com/stelioswinters/curioid  
**Active branch:** `rebuild/curioid-2.0-foundation`  
**Active PR:** https://github.com/stelioswinters/curioid/pull/56  
**Production:** untouched. Do not merge or deploy before the acceptance gates below pass.

## Current GitHub baseline

- PR #56 is the only open rebuild PR. It remains open and unmerged.
- Current branch head: `dc29f40c05e1aa07bb96543446a36023485a1153`.
- Current `main`: empty-tree commit `3855c3527db6b5ea1d71f32cba907b728f1c86a5`.
- Preserve the last full v0.1.625 source snapshot `4fb229efa31144272f51c03135b5de3475507421` as rollback and recovery evidence. Do not merge this rebuild into the empty tree.
- The exact current head `adf94a73303132536114e9ed7c5b85ef7343409f` passed both push workflow [48852509432](https://github.com/stelioswinters/curioid/actions/runs/48852509432) and PR workflow [48852525268](https://github.com/stelioswinters/curioid/actions/runs/48852525268). Both completed successfully with all 22 workflow steps.
- The accepted run includes the new Echonoise/THROAT Chromium migration and shared pronunciation handoff test. The browser test serves the assembled combined preview so the real legacy THROAT page and shared audio assets are available.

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
- The first migrated 2.0 slice includes the five-voice, 16-step sequencer, A-D pattern banks, tempo/key/scale/tone controls, local Web Audio start/stop, Songbook save/load, lyric editing, pronunciation analysis and JSON backup export.
- Session, Songbook, Lexicon studies/imported palettes, arcade stats and theme/audio preferences are copied from exact source-verified legacy localStorage keys into separate owner records. Legacy keys remain read-only migration sources. Original values are not cleared or rewritten. Legacy Echo Cabinet and Choir patterns are included in the session recovery archive.
- Echonoise remains the sole owner of custom pronunciation overrides. The existing `apps/audio/vocal-lexicon.js` and `data/audio/vocal-lexicon-data.json` are reused lazily; the 3 MB pronunciation dataset is not duplicated in the new app bundle.
- THROAT's reader now checks the active Echonoise 2.0 session record at `echonoise-os/echonoise-os/workspace/session` first and only falls back to the original `curioid-echonoise-state-v1` key when the 2.0 record is absent. THROAT remains a read-only consumer. The Echonoise route sends the lyric to the preserved `/curioid/throat-lab.html?phrase=...` route.
- Chromium acceptance on exact head `adf94a73303132536114e9ed7c5b85ef7343409f` proved synthetic session/Songbook/Lexicon/arcade/preferences migration, legacy key preservation, sequencer edit and IndexedDB autosave, Songbook append, local audio start/stop, shared dictionary fetch, backup download, direct THROAT handoff, and that THROAT performs the updated 2.0 custom pronunciation instead of the stale legacy override.
- This is an accepted first migration slice, not full Echonoise feature parity. The legacy Echonoise route is deliberately retained while the remaining piano roll, full song arrangement, extended Vocal Synth, Voicebank Manager, Choir Matrix, Echo Chamber/effects, Audio Console/mixer, Music Arcade and remaining studio settings are migrated and accepted.

## Latest exact PR workflow evidence

Push workflow [48852509432](https://github.com/stelioswinters/curioid/actions/runs/48852509432) and PR workflow [48852525268](https://github.com/stelioswinters/curioid/actions/runs/48852525268) passed every workflow step on the same exact head `adf94a73303132536114e9ed7c5b85ef7343409f`:
- Registry and storage ownership/backup contracts.
- TypeScript checks, Astro checks and static build.
- Actual combined static release assembly and declared legacy route checks.
- Chromium tests for THROAT, One-Button Ritual, Doors98/Sandbox, Echonoise/THROAT ownership handoff and UMBRA.
- Same-path service-worker transition and offline preservation, including old caches and synthetic localStorage/IndexedDB sentinels.
- IndexedDB, OPFS, restore and browser-restart paths.
- Four responsive homepage comparison captures and artifact uploads.

Artifacts from that PR workflow:
- Combined static build: artifact `16557578355`, 8,121,851 bytes, SHA-256 `7cd1bd2fa8431a7333252db60fb7be2b52c7e5c4152a9583f15ea1c5f52bb5dd`.
- Responsive comparison: artifact `16558112697`, 8,516,707 bytes, SHA-256 `c9f5887758a1aa0bc0d6a8ae7f91f5f0f11857a9b2aba3b13d001b52e6c757cf`.
- These are short-lived Actions artifacts, not a production release or final GitHub source ZIP.

## Remaining work, highest priority first

1. Complete Echonoise's remaining workspace parity: piano roll, full song arrangement, extended Vocal Synth, Voicebank Manager, Choir Matrix, Echo Chamber/effects, Audio Console/mixer, Music Arcade and settings. Preserve the accepted single pronunciation owner and THROAT read-only handoff.
2. Migrate a representative story archive, then DUO's networking/game-state path and Espen Pro's high-load video import/edit/export workflow. Use synthetic data for migration and acceptance; do not bulk-migrate visitor data.
3. Continue Phase 5 app-family migration in blueprint order: Stories and smaller Web Experiments, Games, Digital Art, Listen, Creative Workspaces, then final Doors98/Sandbox parity.
4. Add exhaustive browser route, alias, app launch/return and feature parity across the full 49+15 inventory.
5. Complete human visual review, pixel-level comparison where appropriate, physical-device review, keyboard/screen-reader accessibility, real-device performance/memory profiling, offline/update and backup/restore acceptance.
6. Verify owner-side hosting response, custom-domain path, response headers, cache/worker behavior and rollback. The automation runner's custom-domain probe has previously returned HTTP 403, so production delivery remains unverified.
7. Only after all release gates pass, build the full GitHub-source ZIP and SHA-256 from the exact accepted commit, confirm rollback, and obtain explicit production cutover approval.

## Release boundary

Implemented, CI-verified, human-accepted, merged and deployed are separate states. The current combined build is a preview artifact only. The new Echonoise first-slice migration and shared THROAT handoff are CI/browser accepted, but full Echonoise parity and all wider portfolio release gates remain incomplete. Do not merge PR #56, change `main`, change hosting/DNS, purge caches, access real visitor storage or deploy the new homepage until the required gates and explicit release approval are satisfied.
