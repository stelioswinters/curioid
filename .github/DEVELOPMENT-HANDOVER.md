# CURIOID 2.0 development handover

**Updated:** 12 December 2026, 02:10 UTC  
**Repository:** https://github.com/stelioswinters/curioid  
**Active branch:** `rebuild/curioid-2.0-foundation`  
**Active PR:** https://github.com/stelioswinters/curioid/pull/56  
**Production:** untouched. Do not merge or deploy before the acceptance gates below pass.

## Current GitHub baseline

- PR #56 is the only open rebuild PR. It remains open and unmerged.
- Current code candidate head: `0c50bb9b643ec1c54f42ff98673e018bc6d63b6b`.
- Current `main`: empty-tree commit `3855c3527db6b5ea1d71f32cba907b728f1c86a5`.
- Preserve the last full v0.1.625 source snapshot `4fb229efa31144272f51c03135b5de3475507421` as rollback and recovery evidence. Do not merge this rebuild into the empty tree.
- The prior accepted code head `e3cccd4caa2931cfaa94f5ea89bbc0c24738b33a` passed push workflow [48913033315](https://github.com/stelioswinters/curioid/actions/runs/48913033315) and PR workflow [48913038364](https://github.com/stelioswinters/curioid/actions/runs/48913038364), with all 28 steps successful. The current candidate adds the four remaining Strange Archive worlds. On code head `0c50bb9b643ec1c54f42ff98673e018bc6d63b6b`, both push workflow [48916655141](https://github.com/stelioswinters/curioid/actions/runs/48916655141) and PR workflow [48916661315](https://github.com/stelioswinters/curioid/actions/runs/48916661315) completed successfully with all 26 steps, including all four Strange Archive browser checks. The final responsive layout patch is on candidate `5e9b9da4d0c1042a184ce29ef80b997097c7d8ec`. Its push workflow [48916968581](https://github.com/stelioswinters/curioid/actions/runs/48916968581) and PR workflow [48916971375](https://github.com/stelioswinters/curioid/actions/runs/48916971375) are still running. Both have passed source and storage prechecks, TypeScript/Astro/static build and combined route assembly. The Chromium suite is in progress. Do not mark the final responsive patch as fully accepted until both workflows finish successfully.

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


### Museum of Almost Real Things, first Story Archive pilot

- Dedicated route: `/curioid/apps/museum-almost/`. Stable app ID and storage owner: `museum-almost`; namespace: `museum-almost/collection`; schema version: 1.
- The complete 54-object collection is recovered from the original `runtime/projects/projects-core.js` array. The migration preserves each title, metadata, description, curatorial note, catalogue code, collection label and original vector drawing. It does not replace the collection with a sample or generated records.
- The standalone experience includes object search, collection filtering, random selection, a persistent object detail panel, saved artifacts and responsive layouts.
- The legacy favorites key `curioid-museum-favorites-v2` remains read-only. Its numeric artifact indices are validated and converted to stable IDs `museum-object-001` through `museum-object-054` in the Museum-owned record. Favorites are saved using the app storage contract and compare-and-put conflict handling.
- Malformed/out-of-range legacy favorites are not overwritten. The collection remains browsable, while favorite editing is disabled until the source can be recovered. The original key is never cleared or rewritten. Browser acceptance uses synthetic `[2,5]` and malformed `[99]` values only.
- Chromium acceptance on exact head `e3cccd4caa2931cfaa94f5ea89bbc0c24738b33a` verifies all 54 cards, the recovered first object, search, collection filter, random selection, migration to stable object IDs, owner/namespace isolation, save/reload, unchanged source key and malformed-source read-only behavior.
- This is the first accepted Story Archive migration pilot, not completion of the whole Stories category. Atlas of Unclaimed Names, The Office of Missing Minutes, The Registry of Unreturned Doors and Unbuilt Tomorrow remain distinct legacy experiences and are not folded into the Museum.

### Echonoise Studio and THROAT handoff

- Standalone Echonoise 2.0 route: `/curioid/apps/echonoise/`. Stable ID and storage owner: `echonoise-os`; namespace: `echonoise-os/workspace`; schema version: 1.
- The current standalone studio includes the five-voice, 16-step sequencer, A-D pattern banks, full song arrangement, editable Piano Roll, Songbook save/load, lyric editing, pronunciation analysis and JSON backup export. It also includes the Choir Matrix, per-voice level/pan/harmony controls, the EchoWeave effects chain, room and detuning controls, a dictionary-driven formant and consonant Vocal Synth, and the Voicebank Manager for local UTAU/OpenUtau `oto.ini` metadata plus matching WAV recordings. The recorded singer uses stress-aware phoneme durations, phrase/cadence timing, cross-syllable VCV alias context, diphthong-aware vowels, local phonetic fallbacks for missing or damaged aliases and `oto.ini` timing metadata. The four-mode Music Arcade includes Rhythm Grid, Center Guard, Interval Ear and Chord Ear.
- Session, Songbook, Lexicon studies/imported palettes, arcade stats and theme/audio preferences are copied from exact source-verified legacy localStorage keys into separate owner records. Legacy keys remain read-only migration sources. Original values are not cleared or rewritten. Legacy Echo Cabinet and Choir patterns are included in the session recovery archive.
- Echonoise remains the sole owner of custom pronunciation overrides. The existing `apps/audio/vocal-lexicon.js` and `data/audio/vocal-lexicon-data.json` are reused lazily; the 3 MB pronunciation dataset is not duplicated in the new app bundle.
- THROAT's reader now checks the active Echonoise 2.0 session record at `echonoise-os/echonoise-os/workspace/session` first and only falls back to the original `curioid-echonoise-state-v1` key when the 2.0 record is absent. THROAT remains a read-only consumer. The Echonoise route sends the lyric to the preserved `/curioid/throat-lab.html?phrase=...` route.
- Chromium acceptance on exact code head `10eac42cb6ef726cbe8a849241824927831bc251` covers all previous Echonoise migration, sequencer, arrangement, Piano Roll, Songbook, Choir Matrix, EchoWeave, THROAT handoff, voicebank import, alias save/reload and four Arcade mode cases. The new singer checks verify punctuation-based phrase boundaries and ordered start times, stress/class-based phoneme timing, recorded sample playback, missing-alias phonetic fallback rather than MIDI placeholders, fallback vowel formants/diphthongs, fallback consonant synthesis, cross-syllable contextual alias state and cleanup through the existing audio-node lifecycle. `oto.ini` preutterance, overlap and sample playback rate are retained. The THROAT handoff retains the punctuated lyric and remains read-only.
- The migrated 2.0 studio is an accepted substantial feature slice, not full legacy parity. The Voicebank Manager, four Music Arcade modes and current recorded/formant Vocal Synth paths are implemented and exact-head CI/browser accepted. The legacy Echonoise route remains available while any uncovered legacy studio workflows/settings and broader legacy parity are completed. Imported recordings remain session-local and require re-import after reload.

## Latest exact PR workflow evidence

Push workflow [48913033315](https://github.com/stelioswinters/curioid/actions/runs/48913033315) and PR workflow [48913038364](https://github.com/stelioswinters/curioid/actions/runs/48913038364) both completed successfully on exact code head `e3cccd4caa2931cfaa94f5ea89bbc0c24738b33a`. Both passed all 28 workflow steps.

Accepted checks include:
- Registry and storage ownership/backup contracts, strict TypeScript/Astro checks and static build.
- Combined static release assembly and declared legacy route checks.
- Chromium tests for THROAT, One-Button Ritual, Doors98/Sandbox, Echonoise/THROAT, Museum Story Archive, UMBRA and all four imported games.
- Museum migration: all 54 recovered objects and original line-art drawings, searchable/filterable collection, standalone route, synthetic legacy favorites conversion, owner-scoped IndexedDB save, reload recovery, untouched legacy key and malformed-record protection.
- Echonoise: sequencer, arrangement, Piano Roll, Songbook, Choir Matrix, EchoWeave, shared dictionary, Voicebank Manager, four Music Arcade modes and Voicebank Vocal Synth stress/phrase/VCV/phonetic fallback behaviour.
- Same-path service-worker transition and offline preservation, IndexedDB, OPFS, restore and browser restart.
- Four responsive homepage comparison captures and artifact uploads.

Push workflow artifacts:
- Combined static release: artifact `16589416768`, 8,220,559 bytes, SHA-256 `dd27f1d67a9ef3f93d04d76f1cf530a66394bb57cdd6b8208ebd7fe23d4a4238`.
- Responsive comparison: artifact `16589038939`, 8,685,791 bytes, SHA-256 `c65e46f5d442d5ee524bae3d16f78125b13f4fabaceeb434e8e9a73e02e02a59`.

PR workflow artifacts:
- Combined static release: artifact `16589411231`, 8,220,559 bytes, SHA-256 `d7d3bea009c0565da39831a94b14617ac4357310ccfee6b787529bb082498969`.
- Responsive comparison: artifact `16590325576`, 8,685,864 bytes, SHA-256 `18c7f25857e6b4f2d78b6927d1c595581b3266fcd519e9d8e186354cc2371f20`.

These are temporary Actions preview artifacts, not the final full-source GitHub ZIP and not a production release.
## Remaining work, highest priority first

1. Complete human visual, interaction and accessibility review for the four newly migrated story worlds. Migrate the Room 00-59 / Field Notes connection as its own capability slice without merging the story worlds. The Museum pilot and four separate archives now have dedicated source, storage and browser acceptance. Preserve their legacy sources as read-only.
2. Continue DUO networking/game-state and separate-device 1v1 acceptance, then Espen Pro high-load media import/edit/export. Reconcile recovered Espen Pro source before claiming parity. Use synthetic data for migration and acceptance; do not bulk-migrate visitor data.
3. Continue Phase 5 app-family migration in blueprint order: Stories and smaller Web Experiments, Games, Digital Art, Listen, Creative Workspaces, then final Doors98/Sandbox parity.
4. Add exhaustive browser route, alias, app launch/return and feature parity across the full 49+15 inventory.
5. Complete human visual review, pixel-level comparison where appropriate, physical-device review, keyboard/screen-reader accessibility, real-device performance/memory profiling, offline/update and backup/restore acceptance.
6. Verify owner-side hosting response, custom-domain path, response headers, cache/worker behavior and rollback. The automation runner's custom-domain probe has previously returned HTTP 403, so production delivery remains unverified.
7. Only after all release gates pass, build the full GitHub-source ZIP and SHA-256 from the exact accepted commit, confirm rollback, and obtain explicit production cutover approval.


### Four remaining Strange Archive worlds, implementation and dedicated browser acceptance

The four remaining story worlds are now separate CURIOID 2.0 experiences. Their content was recovered directly from the legacy source commit `4fb229efa31144272f51c03135b5de3475507421`, from `runtime/projects/categories/projects-category-strange-archives.js`. The source arrays were retained, not replaced with sample or generated story records.

- Atlas of Unclaimed Names: 32 place records, route `/curioid/apps/atlas-unclaimed/`, app/storage owner `atlas-unclaimed`, namespace `atlas-unclaimed/claims`, legacy key `curioid-atlas-claims-v1`. Its interface supports search, claimed/unclaimed filtering, claim/release, random selection, copy and export.
- The Office of Missing Minutes: 24 case records, route `/curioid/apps/missing-minutes/`, owner `missing-minutes`, namespace `missing-minutes/cabinet`, legacy key `curioid-missing-minutes`. Its interface supports case search, duration filters, claim/return and random case. The separate Room 00-59 / Field Notes feature is still reached through the original-edition link and is not claimed as ported.
- The Registry of Unreturned Doors: 18 door records, route `/curioid/apps/unreturned-doors/`, owner `unreturned-doors`, namespace `unreturned-doors/visits`, legacy key `curioid-unreturned-doors`. Its interface supports search, record inspection and persistent visits.
- Unbuilt Tomorrow: 54 future-design proposals, route `/curioid/apps/unbuilt-tomorrow/`, owner `unbuilt-tomorrow`, namespace `unbuilt-tomorrow/reading`. It supports field filtering and previous/next/random navigation. The legacy archive had no save key, so no artificial persistence or migration was added.

The 128 original records stay in four data collections and four app manifests. Their stable app IDs and separate storage owners are preserved. Legacy numeric save lists are range-checked and mapped to stable IDs. The old localStorage keys remain allowlisted read-only sources. The migration never clears or rewrites them. Malformed or out-of-range values are preserved and make the relevant archive read-only. App-owned saves use the shared compare-and-put revision mechanism so a concurrent write cannot silently overwrite a newer record.

A shared Astro page component provides the common shell, while each world retains its own title, narrative framing, record structure, accent treatment and interactions. Routes are registered separately in the Stories catalogue. The common browser bundle is built as part of normal dev and production builds.

Dedicated exact-head acceptance on candidate `0c50bb9b643ec1c54f42ff98673e018bc6d63b6b`:
- Source and migration contract checks passed for all 128 source records, four separate app/storage owners, route registrations, stable IDs and invalid legacy values.
- Chromium checks passed for all four independent routes, source record counts, Atlas/Missing Minutes/Door search, legacy migration into app-owned IndexedDB records, original-key immutability, save changes and reload persistence, malformed-source read-only behavior, and Unbuilt Tomorrow navigation and filtering.
- The PR workflow run is [48916661315](https://github.com/stelioswinters/curioid/actions/runs/48916661315). Its archive-specific browser and source-contract steps passed. The whole PR workflow is still completing its final combined game and responsive screenshot checks at this handover update. Push workflow [48916655141](https://github.com/stelioswinters/curioid/actions/runs/48916655141) is checking the same candidate. Record the final workflow conclusions separately when they finish.

Implementation and dedicated archive acceptance are complete on the candidate. Human visual review, full keyboard/screen-reader review and special Room 00-59 / Field Notes migration are still open. These four story worlds have not been merged or deployed.


### Final door-grid responsive correction

- Code commit `2703e364fc2d25cc4854f71c87d4bbfd110f0d15` corrects the Registry of Unreturned Doors list class so the existing two-column desktop grid and one-column mobile rule actually apply.
- Browser contract commit and current code candidate: `5e9b9da4d0c1042a184ce29ef80b997097c7d8ec`.
- The Strange Archive browser test now explicitly asserts two grid columns at desktop width and one at mobile width.
- The previous exact-head candidate `0c50bb9b643ec1c54f42ff98673e018bc6d63b6b` passed both full 26-step workflows. The new candidate has passed type-check/Astro/static build and combined route assembly in both new runs; its full Chromium results are still pending.

## Release boundary

Implemented, CI-verified, human-accepted, merged and deployed are separate states. The combined build and responsive comparison are preview artifacts only. The imported games, bounded Voicebank Manager, four Music Arcade modes, Vocal Synth parity batch and Museum Story Archive pilot are CI/browser accepted. The rest of the Stories category and wider portfolio migration/release gates remain incomplete.
