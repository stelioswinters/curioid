# CURIOID 2.0 development handover

**Updated:** 11 December 2026 18:16 UTC  
**Repository:** https://github.com/stelioswinters/curioid  
**Active branch:** `rebuild/curioid-2.0-foundation`  
**Active PR:** https://github.com/stelioswinters/curioid/pull/56  
**Production:** untouched. Do not merge or deploy before the acceptance gates below pass.

## Current GitHub baseline

- PR #56 is the only open rebuild PR. It remains open and unmerged.
- Current branch head: `dc29f40c05e1aa07bb96543446a36023485a1153`.
- Current `main`: empty-tree commit `3855c3527db6b5ea1d71f32cba907b728f1c86a5`.
- Preserve the last full v0.1.625 source snapshot `4fb229efa31144272f51c03135b5de3475507421` as rollback and recovery evidence. Do not merge this rebuild into the empty tree.
- The latest PR workflow, run [48844860437](https://github.com/stelioswinters/curioid/actions/runs/48844860437), completed successfully with all 22 steps on PR head `dc29f40c05e1aa07bb96543446a36023485a1153`.
- The matching push workflow, run [48844848588](https://github.com/stelioswinters/curioid/actions/runs/48844848588), was still in progress at Chromium installation when this handover was prepared. Do not record that push run as passed unless its final conclusion is success.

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

## Latest exact PR workflow evidence

Run [48844860437](https://github.com/stelioswinters/curioid/actions/runs/48844860437) passed every workflow step:
- Registry and storage ownership/backup contracts.
- TypeScript checks, Astro checks and static build.
- Actual combined static release assembly and declared legacy route checks.
- Chromium tests for THROAT, One-Button Ritual, Doors98/Sandbox and UMBRA.
- Same-path service-worker transition and offline preservation, including old caches and synthetic localStorage/IndexedDB sentinels.
- IndexedDB, OPFS, restore and browser-restart paths.
- Four responsive homepage comparison captures and artifact uploads.

Artifacts from that PR workflow:
- Combined static build: artifact `16555271605`, 8,099,925 bytes, SHA-256 `4b04a0f5c23368a70c2c6ed1d41660e595c5066c7ffb6467c1a4c984bbcabeec`.
- Responsive comparison: artifact `16555741094`, 8,492,749 bytes, SHA-256 `4bd34108d0ba5286f822c9792a9949e98a8f6f29753f0cd0954fdd17ed0cefe1`.
- These are short-lived Actions artifacts, not a production release or final GitHub source ZIP.

## Remaining work, highest priority first

1. Continue Phase 4 app pilots with Echonoise and the shared voice/audio integration. Keep Echonoise as the sole owner of pronunciation overrides and dictionary data; preserve THROAT's read-only handoff.
2. Migrate a representative story archive, then DUO's networking/game-state path and Espen Pro's high-load video import/edit/export workflow. Use synthetic data for migration and acceptance; do not bulk-migrate visitor data.
3. Continue Phase 5 app-family migration in blueprint order: Stories and smaller Web Experiments, Games, Digital Art, Listen, Creative Workspaces, then final Doors98/Sandbox parity.
4. Add exhaustive browser route, alias, app launch/return and feature parity across the full 49+15 inventory.
5. Complete human visual review, pixel-level comparison where appropriate, physical-device review, keyboard/screen-reader accessibility, real-device performance/memory profiling, offline/update and backup/restore acceptance.
6. Verify owner-side hosting response, custom-domain path, response headers, cache/worker behavior and rollback. The automation runner's custom-domain probe has previously returned HTTP 403, so production delivery remains unverified.
7. Only after all release gates pass, build the full GitHub-source ZIP and SHA-256 from the exact accepted commit, confirm rollback, and obtain explicit production cutover approval.

## Release boundary

Implemented, CI-verified, human-accepted, merged and deployed are separate states. The current combined build is a preview artifact only. Do not merge PR #56, change `main`, change hosting/DNS, purge caches, access real visitor storage or deploy the new homepage until the required gates and explicit release approval are satisfied.
