# CURIOID 2.0 development handover

**Updated:** 12 December 2026, after exact-head workflows #588 and #589
**Repository:** https://github.com/stelioswinters/curioid  
**Active branch:** `rebuild/curioid-2.0-foundation`  
**Active PR:** https://github.com/stelioswinters/curioid/pull/56  
**Production:** untouched. Do not merge or deploy before the acceptance gates below pass.

## Current GitHub baseline

- PR #56 is the only open rebuild PR. It remains open and unmerged.
- Current code-tested candidate head: `327590dc27235954a38abb2055fa6572d63f01ad`.
- Current `main`: empty-tree commit `3855c3527db6b5ea1d71f32cba907b728f1c86a5`.
- Preserve the last full v0.1.625 source snapshot `4fb229efa31144272f51c03135b5de3475507421` as rollback and recovery evidence. Do not merge this rebuild into the empty tree.
- The earlier foundation and Museum pilot were accepted on code head `e3cccd4caa2931cfaa94f5ea89bbc0c24738b33a` (push [48913033315](https://github.com/stelioswinters/curioid/actions/runs/48913033315), PR [48913038364](https://github.com/stelioswinters/curioid/actions/runs/48913038364)). The four remaining Strange Archive worlds and their responsive door-grid correction were accepted on code head `0c50bb9b643ec1c54f42ff98673e018bc6d63b6b` (push [48916655141](https://github.com/stelioswinters/curioid/actions/runs/48916655141), PR [48916661315](https://github.com/stelioswinters/curioid/actions/runs/48916661315)).
- Earlier candidate `54e7640338f2fa25d7dc140d3b0c02cc0379aa30` added the separate Field Notes app and its prerequisite-gated Room 00-59 connection; it is superseded by the accepted homepage/Side Room candidate recorded below. Exact-head push workflow [48918595644](https://github.com/stelioswinters/curioid/actions/runs/48918595644) (run 471) and PR workflow [48918600413](https://github.com/stelioswinters/curioid/actions/runs/48918600413) (run 472) both completed successfully. Both workflows passed strict TypeScript/Astro checks, static build, combined route assembly, all browser suites, Field Notes migration and event-chain acceptance, storage/offline recovery, imported games and four-viewport visual capture. PR #56 remains open and unmerged.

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

## Latest exact PR and push workflow evidence

Current exact tested code head: `54e7640338f2fa25d7dc140d3b0c02cc0379aa30`.

- Push workflow [48918595644](https://github.com/stelioswinters/curioid/actions/runs/48918595644), run 471: completed successfully.
- PR workflow [48918600413](https://github.com/stelioswinters/curioid/actions/runs/48918600413), run 472: completed successfully.
- Both exact-head workflows completed all acceptance stages. The PR workflow completed 28 numbered steps; the push workflow completed its matching source, build, browser, release and responsive comparison pipeline.

Field Notes and Room 00-59 acceptance on this exact head:
- Strict TypeScript/Astro validation and static build passed with separate Field Notes and Strange Archive entries.
- The combined static release assembled successfully and verified all declared legacy routes.
- Field Notes source contracts passed for all five recovered original event definitions, typed prerequisites, mode thresholds, legacy parser validation, app owner and read-only localStorage source.
- Chromium confirmed valid migration of synthetic original Field Notes state into the Field Notes-owned record, mode update, receipt prerequisite, Room 00-59 reveal only at Curious/Deep Explorer, filing into Field Notes, mark-read/archive/export/reload and unchanged original legacy key.
- Chromium confirmed the missing receipt hides Room 00-59 even in Deep Explorer, Subtle mode hides it until the visitor chooses Curious, malformed legacy data is left unchanged and no replacement record is created, and Room 00-59 is not written to ordinary Missing Minutes claims.
- The same runs retained successful browser coverage for THROAT, One-Button Ritual, Doors98/Sandbox, Echonoise, Museum, all four Strange Archive worlds, UMBRA, offline/service-worker preservation, IndexedDB/OPFS restore and browser restart, imported games and four responsive homepage viewports.

Push workflow artifacts:
- Combined static release candidate: artifact `16592276980`, 8,263,314 bytes. [Open exact release artifact](https://api.github.com/repos/stelioswinters/curioid/actions/artifacts/16592276980/zip).
- Four-viewport visual comparison: artifact `16591992448`, 8,683,905 bytes. [Open responsive comparison artifact](https://api.github.com/repos/stelioswinters/curioid/actions/artifacts/16591992448/zip).

PR workflow artifacts:
- Combined static release candidate: artifact `16592378098`, 8,263,314 bytes. [Open PR release artifact](https://api.github.com/repos/stelioswinters/curioid/actions/artifacts/16592378098/zip).
- Four-viewport visual comparison: artifact `16592650829`, 8,683,137 bytes. [Open PR comparison artifact](https://api.github.com/repos/stelioswinters/curioid/actions/artifacts/16592650829/zip).

These are temporary Actions preview artifacts, not the final full-source GitHub ZIP and not a production release. The Field Notes tests use synthetic data only. No visitor notebook is accessed, bulk-copied or altered.

## Remaining work, highest priority first

1. Complete human visual, interaction and accessibility review for the Museum, four separate Strange Archive worlds and Field Notes. The Field Notes notebook and prerequisite-gated Room 00-59 story connection now have dedicated source, migration, contract and Chromium acceptance. Preserve every legacy source as read-only.
2. Continue DUO networking/game-state and separate-device 1v1 acceptance, then Espen Pro high-load media import/edit/export. Reconcile recovered Espen Pro source before claiming parity. Use synthetic data for migration and acceptance; do not bulk-migrate visitor data.
3. Continue Phase 5 app-family migration in blueprint order: Stories and smaller Web Experiments, Games, Digital Art, Listen, Creative Workspaces, then final Doors98/Sandbox parity.
4. Add exhaustive browser route, alias, app launch/return and feature parity across the full 49+15 inventory.
5. Complete human visual review, pixel-level comparison where appropriate, physical-device review, keyboard/screen-reader accessibility, real-device performance/memory profiling, offline/update and backup/restore acceptance.
6. Verify owner-side hosting response, custom-domain path, response headers, cache/worker behavior and rollback. The automation runner's custom-domain probe has previously returned HTTP 403, so production delivery remains unverified.
7. Only after all release gates pass, build the full GitHub-source ZIP and SHA-256 from the exact accepted commit, confirm rollback, and obtain explicit production cutover approval.


### Four remaining Strange Archive worlds, implementation and dedicated browser acceptance

The four remaining story worlds are now separate CURIOID 2.0 experiences. Their content was recovered directly from the legacy source commit `4fb229efa31144272f51c03135b5de3475507421`, from `runtime/projects/categories/projects-category-strange-archives.js`. The source arrays were retained, not replaced with sample or generated story records.

- Atlas of Unclaimed Names: 32 place records, route `/curioid/apps/atlas-unclaimed/`, app/storage owner `atlas-unclaimed`, namespace `atlas-unclaimed/claims`, legacy key `curioid-atlas-claims-v1`. Its interface supports search, claimed/unclaimed filtering, claim/release, random selection, copy and export.
- The Office of Missing Minutes: 24 ordinary case records, route `/curioid/apps/missing-minutes/`, owner `missing-minutes`, namespace `missing-minutes/cabinet`, legacy key `curioid-missing-minutes`. It supports case search, duration filters, claim/return and random case. Room 00-59 is an unlisted clue, not case 25 in the claimable list. It appears only after Unclaimed Receipt has been filed in Field Notes and discovery mode is Curious or Deep Explorer. Filing Room 00-59 writes only to the separate Field Notes owner, not to Missing Minutes claims.
- The Registry of Unreturned Doors: 18 door records, route `/curioid/apps/unreturned-doors/`, owner `unreturned-doors`, namespace `unreturned-doors/visits`, legacy key `curioid-unreturned-doors`. Its interface supports search, record inspection and persistent visits.
- Unbuilt Tomorrow: 54 future-design proposals, route `/curioid/apps/unbuilt-tomorrow/`, owner `unbuilt-tomorrow`, namespace `unbuilt-tomorrow/reading`. It supports field filtering and previous/next/random navigation. The legacy archive had no save key, so no artificial persistence or migration was added.

The 128 original records stay in four data collections and four app manifests. Their stable app IDs and separate storage owners are preserved. Legacy numeric save lists are range-checked and mapped to stable IDs. The old localStorage keys remain allowlisted read-only sources. The migration never clears or rewrites them. Malformed or out-of-range values are preserved and make the relevant archive read-only. App-owned saves use the shared compare-and-put revision mechanism so a concurrent write cannot silently overwrite a newer record.

A shared Astro page component provides the common shell, while each world retains its own title, narrative framing, record structure, accent treatment and interactions. Routes are registered separately in the Stories catalogue. The common browser bundle is built as part of normal dev and production builds.

Dedicated exact-head acceptance on code head `54e7640338f2fa25d7dc140d3b0c02cc0379aa30` passed on both push run [48918595644](https://github.com/stelioswinters/curioid/actions/runs/48918595644) and PR run [48918600413](https://github.com/stelioswinters/curioid/actions/runs/48918600413). Both confirm all 128 source records, four independent routes and storage owners, validated read-only migrations, search, save/reload, malformed-source read-only protection, Unbuilt Tomorrow navigation, and the desktop/mobile door grid. The same workflows passed Field Notes and Room 00-59 acceptance described above.

Implementation and dedicated browser acceptance are complete. Human visual review, full keyboard/screen-reader review and human accessibility testing remain open. These story worlds have not been merged or deployed.

### Final door-grid responsive correction

- Code commit `2703e364fc2d25cc4854f71c87d4bbfd110f0d15` corrects the Registry of Unreturned Doors list class so the existing two-column desktop grid and one-column mobile rule actually apply.
- The browser contract explicitly asserts two grid columns at desktop width and one at mobile width.
- The desktop/mobile assertion and all other Strange Archive browser checks passed on accepted code head `54e7640338f2fa25d7dc140d3b0c02cc0379aa30` in both exact-head workflows.

### Field Notes 2.0 and Room 00-59, separate personal notebook and cross-world clue chain

- Dedicated route: `/curioid/apps/field-notes/`. Stable app/storage owner: `field-notes`; namespace: `field-notes/notes`; schema version: 1. This is a separate personal notebook and does not change primary catalogue IDs or app-category counts.
- The complete five-event definition set is recovered from the original shared anomaly engine at legacy commit `4fb229efa31144272f51c03135b5de3475507421`. Its source project, trigger, mode minimum, event ID, title, story fragment and prerequisites are preserved. The sequence includes Unclaimed Receipt, The Extra Room, The Unfinished Transmission, Room 00-59 and DUO Side Room / 00-59.
- The original `curioid-anomaly-state-v1` localStorage key is an exact read-only migration source. The service validates mode, event IDs, status, source ownership, timestamps, duplicate notes and the maximum note count before copying to Field Notes IndexedDB. It does not clear or rewrite the old key. Malformed or unknown records remain untouched and put the notebook into read-only mode.
- The personal notebook supports discovery-mode setting (Off, Subtle, Curious, Deep Explorer), listing notes, read/archive states, export and explicit clearing. The owner writes use the app storage contract and compare-and-put revision protection. BroadcastChannel/storage events refresh cross-tab readers without changing the owner.
- Room 00-59 is an unlisted story clue inside Missing Minutes, not a 25th claimable case. It appears only after Unclaimed Receipt has been filed and discovery mode is Curious or Deep Explorer. The visitor explicitly files Room 00-59 into Field Notes; the Missing Minutes claims owner is not written. Turning discovery off or lowering the mode does not delete already filed notes.
- The DUO Side Room / 00-59 definition requires Room 00-59 to be filed first. The separate 2.0 bulletin-board destination is implemented and accepted in the later checkpoint below; the wider DUO game/network migration remains separate and unfinished.
- Homepage personal tools expose the standalone Field Notes route. The standard development and production build creates both Field Notes and Strange Archive bundles as separate entries with a shared lazy chunk.
- Exact-head push and PR workflows both passed Field Notes source-contract and Chromium suites. Browser coverage includes read-only migration, mode changes, receipt prerequisite, visibility gating, Room 00-59 filing, Field Notes ownership, ordinary Missing Minutes store separation, mark-read, archive, export, reload, malformed legacy data preservation and cross-app state refresh.
- The new tests use synthetic state only. No visitor notebook is accessed, bulk-copied or altered. This implementation is CI/browser accepted on code head `54e7640338f2fa25d7dc140d3b0c02cc0379aa30` and has not been merged or deployed.

## Release boundary

Implemented, CI-verified, human-accepted, merged and deployed are separate states. The combined build and responsive comparison are preview artifacts only. The imported games, bounded Voicebank Manager, four Music Arcade modes, Vocal Synth parity batch and Museum Story Archive pilot are CI/browser accepted. The rest of the Stories category and wider portfolio migration/release gates remain incomplete.


## Latest homepage discovery and visual-preservation checkpoint

- Current implementation branch: `rebuild/curioid-2.0-foundation`. PR #56 remains open and unmerged. `main` remains the empty-tree commit `3855c3527db6b5ea1d71f32cba907b728f1c86a5`; the protected v0.1.625 recovery source remains `4fb229efa31144272f51c03135b5de3475507421`.
- The earlier exact-head candidate `e5cef885c508e165015a349d5a3fc7fcc6a1ee32` passed both push run [48922279943](https://github.com/stelioswinters/curioid/actions/runs/48922279943) and PR run [48922283982](https://github.com/stelioswinters/curioid/actions/runs/48922283982), including all source, strict build, functional browser, accessibility, offline/storage, imported-game and four-viewport release steps. Both temporary preview artifacts were uploaded. Those runs tested the earlier homepage state, not the current Basic/Advanced change.
- The PR comparison artifact `16594277345` was downloaded and inspected. It confirmed the requested four-card desktop turns, two visible tablet cards and one phone card without horizontal overflow. It also exposed a preservation gap: the new homepage showed all 53 experience cards by default, stretching the preview to 7,384px on desktop and 14,577px on phone compared with the protected source capture at 2,044px and 3,730px respectively. The default catalogue was therefore too dominant even though every category and card was individually available.
- The homepage now starts in **Basic** mode. The full catalogue remains intact and opens through the **Advanced** mode control, category shortcuts, intent cards, top Catalogue link or a non-empty search. Basic mode does not delete or unload any experience. The six connected workshop cards now use native expandable details, with their real app links revealed on demand.
- New source contract: `v2/scripts/verify-homepage-progressive-disclosure.mjs`. New Chromium acceptance: `v2/scripts/verify-homepage-browser.mjs`, covering desktop and phone mode changes, catalogue preservation, Games filtering, intent navigation, category shortcuts, Espen Pro search, workshop keyboard expansion and horizontal overflow. Both checks are wired into the main `npm run check` and GitHub Actions workflow. The responsive screenshot summary now records homepage mode, catalogue visibility and expanded workshops.
- The first Basic/Advanced version was accepted on exact head `460b3e13828c4f877b2f3b05c75561b4da8d45bc`; it has been superseded by the smaller Basic-mode version and exact-head acceptance in the checkpoint below.

### Updated remaining work, highest priority first

1. Review the refreshed Basic-mode homepage captures at desktop, laptop, tablet and phone, then complete visual, interaction and keyboard/screen-reader review for Museum of Almost Real Things, the four separate Strange Archive worlds, Field Notes and DUO Side Room. The screenshot review available to the assistant is not user human sign-off or physical-device acceptance. The custom-domain probe in the capture artifact returned HTTP 403, so owner-side production hosting remains unverified.
2. Continue DUO online/game-state migration: real two-device 1v1, invite acceptance, reconnect and data recovery. Keep identity/signaling separate from IP discovery; a username is not a public IP address. Preserve the existing legacy peer implementation until feature parity is proven.
3. Reconcile Espen Pro source and provenance, then migrate high-load media import, editing, codec capability and export using synthetic projects/media.
4. Continue remaining app-family migration in blueprint order, exhaustive route/alias/feature parity across the 53 primary experiences and 15 nested modes, real-device memory/performance profiling, offline/update and backup/restore acceptance.
5. Verify owner-side hosting response, custom-domain path, headers, cache/worker behavior and rollback. Do not change production, DNS, Pages settings, Cloudflare settings or visitor data during this phase.
6. Create the final full-source GitHub ZIP and SHA-256 only from an exact accepted commit after all release gates, rollback preparation and explicit production cutover approval.

### Release and migration boundary

The DUO Side Room is now implemented as a separate Field Notes-backed 2.0 story destination at `/curioid/apps/duo-side-room/`. It requires Room 00-59 to be filed first and Curious or Deep Explorer mode to reveal an unfiled sign. Explicit filing writes only to the existing Field Notes owner. It creates no duplicate Side Room/DUO save and leaves the original DUO game storage and peer transport untouched. Its source contract, three-state browser test, reload recovery and lower-mode note retention passed on the earlier exact head `e5cef885c508e165015a349d5a3fc7fcc6a1ee32`.

Human acceptance, merge and deployment remain separate states. Keep PR #56 open until the current exact-head push and PR workflows pass, review the new responsive artifacts, and finish the remaining migration/release gates. Production and the legacy fallback remain untouched.

## Latest accepted homepage and Side Room checkpoint, 12 December 2026

### Exact source and GitHub state

- Exact code-tested source head: `327590dc27235954a38abb2055fa6572d63f01ad` on `rebuild/curioid-2.0-foundation`.
- PR #56: open, unmerged and mergeable. It is the active 2.0 rebuild PR: https://github.com/stelioswinters/curioid/pull/56.
- Push workflow #588: [run 48924541742](https://github.com/stelioswinters/curioid/actions/runs/48924541742), completed successfully.
- PR workflow #589: [run 48924547039](https://github.com/stelioswinters/curioid/actions/runs/48924547039), completed successfully.
- Both exact-head workflows completed all source contracts, strict TypeScript/Astro validation, static builds, combined route assembly, desktop/phone homepage browser acceptance, all existing app browser suites, Field Notes and Room 00-59 migration, DUO Side Room, axe/keyboard accessibility, UMBRA, service-worker/offline preservation, IndexedDB/OPFS restore and browser restart, four imported games, four-viewport visual capture and artifact uploads. No failed workflow steps remained.
- Push combined static release artifact: `16595570784`, 8,271,538 bytes, SHA-256 `e11b7401a0614eafd74ae0e44ecab01860a21d2a4162790042b25828f808a90b`.
- Push visual comparison artifact: `16595031363`, 4,639,127 bytes, SHA-256 `8248850ba0081f370487be2ee59ef7cb112d2061fc8e9a74d5ef3e948d9ca1f0`.
- PR combined static release artifact: `16593859979`, 8,271,538 bytes, SHA-256 `3bde26cd5d468b689566f8ddccf50a2e0018b0ee60a33b1a7c0e2bf9b0ae6f7a`.
- PR visual comparison artifact: `16595556330`, 4,638,721 bytes, SHA-256 `5ab100e0bf597aca23799b7df718ea5d43b8677298515d1e7603c2604f0f0d62`.
- These are temporary GitHub Actions preview artifacts, not the final full-source GitHub ZIP and not a production release. The protected `main` snapshot remains the empty-tree commit `3855c3527db6b5ea1d71f32cba907b728f1c86a5`; the v0.1.625 rollback source remains `4fb229efa31144272f51c03135b5de3475507421`. Production remains untouched.

### Homepage progressive disclosure, second compact pass

The default homepage now starts in Basic mode and remains recognisably CURIOID. Basic keeps the hero, four-card featured carousel, six intent choices and nine quick-start experiences visible. It also provides a compact Explore more prompt and direct Field Notes and saved-project shortcuts.

Advanced mode reveals the entire 53-card catalogue, the six connected creative workshops, the five-world story gallery, personal tools and migration detail. The catalogue entries remain in the page and are not deleted or unloaded. The top-level Advanced switch, Explore more prompt, intent cards, category links and search all reveal the relevant Advanced content. Native expandable workshop cards remain keyboard accessible. Search and category filters retain their established combined-filter behavior.

New checks: `v2/scripts/verify-homepage-progressive-disclosure.mjs`, `v2/scripts/verify-homepage-browser.mjs`, and the expanded `v2/scripts/capture-visual-comparison.mjs`. They are wired into the main `npm run check` and foundation GitHub Actions workflow. Browser acceptance covers desktop 1440×900 and phone 390×844, Basic/Advanced visibility, all 53 catalogue entries, intent/category/search, workshop keyboard expansion, Field Notes shortcut and horizontal overflow.

### Measured visual result

The exact push screenshot artifact was downloaded and inspected at all four viewports. The homepage contains no horizontal overflow. Basic mode retained all 53 primary catalogue cards in the hidden document and displayed zero of them until Advanced mode.

| Viewport | Protected original | New Basic mode | Difference |
|---|---:|---:|---:|
| Desktop, 1440px | 2,044px | 1,912px | 132px shorter |
| Laptop, 1280px | 2,025px | 1,943px | 82px shorter |
| Tablet, 820px | 2,559px | 2,139px | 420px shorter |
| Phone, 390px | 3,730px | 3,468px | 262px shorter |

Compared with the first Basic-mode pass (3,302px desktop and 6,174px phone), the second compaction reduces the default homepage by about 42% on desktop and 44% on phone. The original and 2.0 homepage heights are now close at every measured viewport. The four-card carousel displays 4 desktop/laptop cards, 2 tablet cards and 1 phone card, without horizontal overflow.

The visual artifact recorded the protected source reference as legacy commit `4fb229efa31144272f51c03135b5de3475507421`. Its live custom-domain probe still returned HTTP 403, so owner-side production hosting, headers, cache and worker behavior remain unverified. Automated capture and review do not replace physical-device or owner human sign-off.

### DUO Side Room acceptance supersedes the earlier open item

The separate route `/curioid/apps/duo-side-room/` is implemented as a Field Notes-backed bulletin board. It requires the Room 00-59 discovery to be filed first and Curious or Deep Explorer mode to reveal an unfiled sign. Explicit filing writes only to the existing Field Notes owner. It creates no duplicate Side Room/DUO save, leaves the original Field Notes localStorage migration source byte-for-byte unchanged, and does not touch original DUO game storage or peer transport. A saved sign stays visible if discovery mode is later lowered. Dedicated source-contract and Chromium browser checks passed on this exact head.

### Next work, highest priority first

1. Complete human visual, interaction and keyboard/screen-reader review across the homepage and all migrated story destinations: Museum of Almost Real Things, four separate Strange Archive worlds, Field Notes and DUO Side Room. Verify on physical desktop and mobile browsers. The screenshots are suitable for review but do not constitute user sign-off.
2. Continue DUO online/game-state migration: real two-device 1v1, invite acceptance, reconnect and recovery. Preserve the existing peer-auth/transport until feature parity is proven. Keep identity/signaling separate from IP discovery; a username is not a public IP address.
3. Reconcile Espen Pro source and provenance, then migrate high-load media import, editing, codec capability and export using synthetic projects/media.
4. Continue remaining app-family migration in blueprint order, exhaustive route/alias/feature parity for all 53 primary experiences and 15 nested modes, real-device memory/performance profiling, offline/update and backup/restore acceptance.
5. Verify owner-side hosting response, custom-domain path, headers, cache/worker behavior and rollback. Do not change production, DNS, Pages settings, Cloudflare settings or visitor data.
6. Create the final full-source GitHub ZIP and SHA-256 only from an exact accepted commit after all release gates, rollback preparation and explicit production cutover approval.

### Release and human acceptance boundary

The second Basic-mode compaction, DUO Side Room and the existing app acceptance suite are strict-build and exact-head CI/browser accepted on `327590dc27235954a38abb2055fa6572d63f01ad`. PR #56 remains open and unmerged. Human physical-device acceptance, merge and deployment remain separate states. Keep `main`, the live site and the legacy fallback untouched until all release gates and explicit production cutover approval are satisfied.




## DUO online transport regression acceptance, 12 December 2026

### Exact source and GitHub state

- Repository: stelioswinters/curioid.
- Active branch: rebuild/curioid-2.0-foundation.
- Exact code-tested candidate: 628970378efef6ef1f6e6cd6b2af77353e6d5adc.
- PR #56 remains open, unmerged and mergeable. It remains the only active rebuild PR.
- Push workflow #597: run 48926528725, completed successfully on the exact code-tested candidate.
- Pull-request workflow #598: run 48926533801, completed successfully on the same exact code-tested candidate.
- Both workflows passed the complete source-contract and browser pipeline: DUO peer-network contracts, registry, strict TypeScript/Astro checks, production build, combined route assembly, homepage Basic/Advanced browser checks, THROAT audio and export, One-Button Ritual, Doors98/Sandbox, Echonoise, Museum, all four Strange Archive worlds, Field Notes and Room 00-59, DUO Side Room, axe/keyboard story accessibility, UMBRA, service-worker/offline preservation, IndexedDB/OPFS restore and browser restart, four imported games, and responsive capture at desktop, laptop, tablet and phone.
- The new DUO peer-network test emitted passed 12 / total 12 in both workflows. It runs the actual committed legacy apps/duo/duo-peer-auth.js and apps/duo/duo-peer-transport.js in isolated Node VM browser-like contexts.
- Push combined static release artifact: 16596242494, 8,271,538 bytes. Push responsive comparison artifact: 16594994787, 4,638,726 bytes.
- PR combined static release artifact: 16595954670, 8,271,538 bytes. PR responsive comparison artifact: 16596310511, 4,638,747 bytes.
- These are temporary GitHub Actions preview artifacts. They are not the final full-source GitHub ZIP and are not a production deployment.

### DUO contract coverage and migration boundary

The normal v2 npm run check now includes npm run check:duo-peer-network, implemented by v2/scripts/verify-duo-peer-network.mjs. The 12 test groups verify:

1. SHA-384 integrity pins match the exact legacy auth and transport script bytes.
2. PeerJS stays opt-in and absent from startup script resources.
3. Invite secrets remain stable per normalized username in session storage.
4. Both peers complete the mutual HMAC handshake without transmitting the secret.
5. Wrong invite codes, altered challenge nonces and malformed identities are rejected.
6. Queued packets remain immutable and drain in FIFO order after backpressure clears.
7. Transient send failures retry without changing packet content.
8. Oversize and cyclic packets are rejected without damaging the queue.
9. Replaced peer connections cannot reuse or receive stale queued packets.
10. Queue packet/byte limits fail closed and emit diagnostics.
11. Expired queues fail closed instead of replaying stale game actions.
12. UTF-8 byte accounting uses actual encoded size.

The legacy DUO multiplayer implementation remains the feature-complete online reference while the 2.0 game migration is unfinished. This batch did not replace the game engine, PeerJS signaling, peer protocol, game actions, profile storage or legacy routes. No real user data was used. The tests do not establish a successful two-device session, real-world reconnect or adverse-network recovery. A username is an identity, not a public IP address.

### Next work, highest priority first

1. Build the first standalone DUO 2.0 session and transport slice around the preserved auth and message contracts. Retain bot and same-device modes, stable game IDs and all legacy routes. Add invitation acceptance, game-state snapshot/recovery and sequenced action tests around the real 2.0 app integration.
2. Test invitation, 1v1 gameplay, reconnect and recovery on two physically separate devices and at least one adverse network. Do not equate browser automation or two tabs with separate-device acceptance.
3. Complete human visual, interaction and keyboard/screen-reader review across the homepage and migrated experiences. Automation and screenshot captures do not replace physical-device or owner review.
4. Reconcile Espen Pro source and provenance, then migrate high-load media import, editing, codec capability and export using synthetic projects and media.
5. Continue remaining app-family migration in blueprint order, exhaustive route and feature parity, real-device memory/performance profiling, offline/update, backup/restore, owner-side hosting verification and rollback acceptance.
6. Produce the final full-source GitHub ZIP and SHA-256 only from an exact accepted commit after all release gates, rollback preparation and explicit production cutover approval.

### Release and preservation boundary

- main remains at 3855c3527db6b5ea1d71f32cba907b728f1c86a5. Preserve the legacy v0.1.625 rollback source snapshot 4fb229efa31144272f51c03135b5de3475507421.
- PR #56 remains open and unmerged. Passing workflows and preview artifacts do not authorize a merge, release or production cutover.
- Production, Pages configuration, DNS, Cloudflare settings, custom-domain hosting, visitor browser storage and real visitor project data remain untouched. The earlier custom-domain probe returned HTTP 403 to the GitHub runner, so owner-side hosting behavior remains unverified.
- Human acceptance, merge and deployment remain separate states.


## DUO Online 2.0 session pilot implementation checkpoint, 12 December 2026

### Current source and PR state

- Repository: stelioswinters/curioid.
- Active branch: rebuild/curioid-2.0-foundation.
- Branch head at this documentation update: 6f864dfdcd0beddbfd40caf0247101c26ed27f72.
- PR #56 remains open, unmerged, targeting main.
- Main remains at 3855c3527db6b5ea1d71f32cba907b728f1c86a5. Preserve the v0.1.625 rollback snapshot 4fb229efa31144272f51c03135b5de3475507421.

### Pilot implementation

The DUO Online 2.0 implementation batch adds an independent first-party 1v1 pilot at /curioid/apps/duo-online-pilot/. It is a standalone Tic-Tac-Toe session app, not a replacement for the full legacy DUO collection and not a duplicate primary catalogue entry.

The batch includes an app manifest and owner namespace duo-online-pilot/session, a session service for secure invitation acceptance, peer authentication, ordered actions, snapshot exchange, sequence-gap recovery and reconnect, and a lazy browser runtime that reuses the legacy HMAC auth and bounded transport helpers. PeerJS remains opt-in and lazy-loaded. A SHA-256 verified source archive restores nine ordinary editable project files under v2/ only.

Source archive SHA-256: 2011fb38f5e17098099fe7d4a813785dd363c881dc56c8e5833c584119ec3ac4.

### Verification status: not yet accepted

Exact-head runs have repeatedly stopped in check:duo-session while exercising the mismatched-invitation scenario. The observed failure is an unhandled rejection from the authentication waiter during fake peer close. The legacy peer-auth and peer-transport contract tests passing does not prove that the new session integration is accepted.

The latest corrective work:
- Keeps a rejection observer on the internal authentication wait promise while preserving rejection for the caller.
- Makes fake peer close events asynchronous to better match browser data-channel behavior.
- Consolidates test transformations against one session-test source variable so a later restore step cannot overwrite earlier fixes.
- Adds test-scoped unhandled-rejection diagnostics that identify the test responsible and still fail the test run if an unhandled rejection remains.

These changes are diagnostic and stabilization work, not acceptance evidence. Verify the newest exact-head push and PR workflows before marking this checkpoint accepted.

### Remaining work, highest priority first

1. Inspect the newest exact-head workflow logs and fix the real promise ownership or peer-close lifecycle issue. Do not suppress unhandled rejections or weaken invalid-invitation assertions. Run the focused suite under Node 22.23.4, matching CI.
2. Require check:duo-session, check:duo-online-pilot, the dedicated Chromium invitation/1v1/recovery/reconnect flow and the full CURIOID 2.0 push and PR workflows to pass on one exact head.
3. Validate invitations, 1v1 play, recovery and reconnect on two physically separate devices and at least one adverse network. Browser automation and two tabs are not physical-device acceptance.
4. Continue remaining DUO game-family parity after the session foundation is accepted. Keep legacy DUO and its stable routes available until feature parity and rollback are proven.
5. Continue Espen Pro source/provenance recovery and high-load media import/edit/export migration using synthetic projects and media.

### Preservation boundary

PR #56 remains open and unmerged. Main, the live site, production hosting, DNS, Pages settings, Cloudflare settings, visitor browser storage and real visitor project data remain untouched. Human review, physical-device acceptance, merge and deployment remain separate gates.

## DUO Online pilot recovery and Espen Pro source inventory, 12 December 2026

### Exact current repository state

- Branch: `rebuild/curioid-2.0-foundation`.
- Exact head when this checkpoint was written: `11a34edd319886dc51b05f367fee2f14c222e473`.
- PR #56 remains open and unmerged: https://github.com/stelioswinters/curioid/pull/56.
- Exact-head push workflow [48946138093](https://github.com/stelioswinters/curioid/actions/runs/48946138093) and PR workflow [48946143119](https://github.com/stelioswinters/curioid/actions/runs/48946143119) both failed in `check:duo-session`. The source bundle restore, builds, registry, Strange Archives, Field Notes, DUO Side Room and legacy peer-network checks passed before the session integration step.
- The most recent session failure occurred during the normal `connectTo` path at `verify-duo-session.mjs:267`, with the waiter receiving the stale disconnected state. The earlier invalid-invite failure was changed by making the waiter resolve an optional error value and letting the public async method throw it. That design is not accepted because the current happy-path integration test still fails.
- Do not mark the DUO Online pilot accepted, do not claim the browser test passed, and do not proceed to physical-device acceptance. Do not weaken the wrong-invite assertion.
- The latest experiment is in `v2/scripts/restore-duo-online-pilot-source.mjs`, which restores nine source files from the six-part source bundle with the original compressed SHA-256 integrity check. Treat the generated local files as derived output, not as the source of truth.
- Next DUO action: inspect the full test source around line 267 and the exact `connectTo` / reconnect state transitions. Preserve the existing passing 12/12 peer-network contract checks. Make one lifecycle correction with focused tests for fresh invitation, bad invite, dropped connection and reconnect. Then require exact-head push and PR workflows, plus the Chromium pilot, to pass on the same SHA. Do not repeat assertion-only edits or suppress unhandled rejections.

### Espen Pro source recovery evidence

The rollback-era branch contains the real Espen Pro implementation, not just a missing placeholder:

- `espen-pro.html`, 18,719 bytes, release metadata `v0.1.625`, Git blob `01a3cd0d52a2fde4599a566856f834763e700319`. It loads first-party assets with integrity pins and declares the standalone local-first video and motion studio.
- `apps/video/espen-pro-app.js`, 91,529 bytes, Git blob `8fe34c9cbc50f676fe7b5ba8fdf31f504589f953`.
- `apps/video/espen-pro-engine.js`, 19,037 bytes, Git blob `7e7bff87ad397c4ab3bd412a5be02bbd59a5a5ae`.
- `apps/video/espen-pro.css`, 18,699 bytes, Git blob `3b31f100e1ce144fd92ccd2342ebcfbcdbc1ee68`.
- The HTML references both JavaScript assets and the stylesheet using explicit SHA-384 integrity values. Source inspection confirms MediaRecorder, captureStream, keyframes, requestAnimationFrame, project import/export controls, undo/redo controls and an engine with project validation and keyframe interpolation.
- Git history shows the app script, engine and stylesheet were added in commit `208128b117f2610ba7dd0ae2955839ae1944a44f` on 11 December 2026. The matching HTML entry was added in commit `4fb229efa31144272f51c03135b5de3475507421`, the preserved v0.1.625 rollback snapshot. The root HTML's current metadata still identifies v0.1.625.
- This is verified source provenance and a recovered source inventory, not yet a completed 2.0 migration. Next Espen phase must read all three assets and the HTML in full, inventory actual project schema and feature behavior, pin migration tests and media fixtures, and preserve the original source untouched. Do not promise codec/export compatibility until tested.

### Safety and release boundary

- `main` remains the empty-tree baseline `3855c3527db6b5ea1d71f32cba907b728f1c86a5`.
- Rollback snapshot `4fb229efa31144272f51c03135b5de3475507421` remains preserved.
- Production, Pages, DNS, Cloudflare and visitor data remain untouched. PR #56 is not merged.

## CURIOID autonomous build checkpoint, 12 December 2026 (latest)

- Current branch head: `59818c24d8ac4e6965b5248d40f89d93d3693692`.
- PR #56 remains open and unmerged.
- DUO Online 2.0 pilot is implemented as a standalone first-party 1v1 pilot, but is NOT accepted. Exact-head push workflow `48946138093` and PR workflow `48946143119` both fail at `check:duo-session`. The current failure is the normal `connectTo` path at test line 267 receiving a disconnected-state error. Do not mark the pilot accepted, do not claim the browser tests passed, and do not weaken invalid-invite coverage.
- Next DUO action: inspect test source around line 267 and trace current connection generation, state status and close events for fresh invitation, bad invite, dropped connection and reconnect. Make one focused lifecycle correction, then require focused session/source checks, dedicated Chromium acceptance and full push/PR workflows on one exact SHA.
- Espen Pro source recovery is confirmed in the preserved branch: `espen-pro.html` 18,719 bytes; `apps/video/espen-pro-app.js` 91,529 bytes; `apps/video/espen-pro-engine.js` 19,037 bytes; `apps/video/espen-pro.css` 18,699 bytes. The HTML has v0.1.625 metadata and SHA-384 asset pins. The app includes MediaRecorder, captureStream, keyframes, requestAnimationFrame, import/save/export, undo/redo; the engine includes project validation and keyframe interpolation. App/engine/style upload commit is `208128b117f2610ba7dd0ae2955839ae1944a44f`; matching HTML is in rollback snapshot `4fb229efa31144272f51c03135b5de3475507421`. This is recovered source, not a 2.0 migration.
- After DUO session is accepted, fully inspect Espen Pro source/schema, create synthetic media fixtures and owner-scoped migration tests, preserve original files, and verify codecs/export in real browsers before claiming compatibility.
- `main` remains `3855c3527db6b5ea1d71f32cba907b728f1c86a5`; v0.1.625 rollback snapshot remains `4fb229efa31144272f51c03135b5de3475507421`. Production, Pages, DNS, Cloudflare and visitor data remain untouched.


## DUO Online browser workflow correction and accepted exact-head verification, 12 December 2026

### Exact source and GitHub state

- Repository: stelioswinters/curioid.
- Active branch: rebuild/curioid-2.0-foundation.
- Exact code-tested commit: ebb6d42a2bde65dab729a9ce682e7de9ef0beb4d.
- PR #56 remains open, unmerged and mergeable: https://github.com/stelioswinters/curioid/pull/56.
- Production main remains at 3855c3527db6b5ea1d71f32cba907b728f1c86a5.
- Push workflow 48950696109 passed on the exact code-tested commit: https://github.com/stelioswinters/curioid/actions/runs/48950696109.
- Pull-request workflow 48950700132 passed on the same branch commit: https://github.com/stelioswinters/curioid/actions/runs/48950700132.
- Both workflows completed all 37 steps successfully. This includes strict source/build checks, all configured app browser suites, storage and offline checks, DUO Online, all four imported games, responsive screenshots and preview artifact uploads.
- DUO peer-network contract checks passed 12/12. DUO session integration checks passed 12/12. The dedicated Chromium step "Exercise DUO Online 2.0 invitation, 1v1 moves and reconnect" passed in both workflows.
- The code-tested commit changes workflow execution order only. It does not change application source, game protocol, invitation validation, authentication or storage.

### Root cause and correction

The previous CI failure was a browser-test harness lifecycle conflict, not a failing DUO session contract. The workflow started the shared static Astro preview on port 4321 before launching the dedicated DUO Online browser verifier. The verifier restores from the integrity-checked DUO source bundle and starts its own Astro preview on port 4337. Astro refused that second preview because a preview process for the same project was already running.

The workflow now runs the DUO Online browser verifier before starting the shared static preview. The verifier completes and cleans up its own preview first. The workflow then starts the shared preview for the four imported-game browser checks and responsive visual capture. No browser tests were skipped, deleted or weakened.

### Exact-head evidence and temporary artifacts

Push workflow artifacts:
- Combined static preview artifact 16606284466, 8,290,988 bytes.
- Responsive comparison artifact 16606299464, 4,639,282 bytes.

Pull-request workflow artifacts:
- Combined static preview artifact 16607315808, 8,290,988 bytes.
- Responsive comparison artifact 16606487508, 4,639,095 bytes.

These are temporary GitHub Actions preview artifacts, not the final full-source GitHub ZIP and not a production deployment. They expire on 13 December 2026. Preserve the exact tested source commit separately; do not treat artifact availability as a release or cutover signal.

### Espen Pro migration source audit

The preserved v0.1.625 rollback snapshot at 4fb229efa31144272f51c03135b5de3475507421 contains the full original Espen Pro app:

- espen-pro.html, Git blob 01a3cd0d52a2fde4599a566856f834763e700319.
- apps/video/espen-pro-app.js, Git blob 8fe34c9cbc50f676fe7b5ba8fdf31f504589f953.
- apps/video/espen-pro-engine.js, Git blob 7e7bff87ad397c4ab3bd412a5be02bbd59a5a5ae.
- apps/video/espen-pro.css, Git blob 3b31f100e1ce144fd92ccd2342ebcfbcdbc1ee68.

Source inspection confirms a canvas-based multi-track editor with video, audio, image, caption and overlay tracks; 50-plus motion effects; per-clip keyframes; magnetic timeline editing; undo/redo; screen and webcam recording; local media import; WebM, WAV, SRT and PNG output; and JSON project import/export.

The project format is version 4 on export and the validator accepts versions 3 and 4. It has a 2 MiB project JSON limit, 256 clip limit, 60-minute timeline limit, safe canvas dimension bounds, unique clip IDs, compatible track/kind validation and up to 64 keyframes per clip. Imported media is not embedded in project JSON. Projects preserve media names and source identifiers and require explicit relinking when reopened.

The legacy app uses browser-local Blob URLs and explicit download-based project JSON rather than an existing IndexedDB, OPFS or localStorage project owner. Video export is real-time canvas capture through MediaRecorder and supported WebM MIME types, not a promise of MP4 encoding. WAV export uses an OfflineAudioContext and is limited to five minutes and 64 MiB of source audio. SRT caption output and PNG frame export are also present.

The current 2.0 creative-workspaces registry already contains Espen Pro as a primary Creative Workspaces entry, cross-listed in Digital Art, with legacyPath espen-pro.html. It has no v2Path and therefore still launches the original edition. The source audit is not a completed migration.

### Next work, highest priority first

1. Begin the Espen Pro 2.0 migration from the verified legacy v0.1.625 source. Preserve the original files and direct route until parity is proven.
2. Keep the existing version 3/4 project JSON import path compatible. Design a versioned 2.0 owner-scoped project record and media ownership/relink model without silently uploading user media or losing projects.
3. Preserve the top-level browsing context for screen and camera capture. Do not mount the capture app inside an iframe. Retain feature detection for MediaRecorder, WebM, AudioContext and OfflineAudioContext and report unsupported formats honestly.
4. Add synthetic video, audio and image fixtures. Verify project validation, import, relink, timeline playback, keyframe interpolation, undo/redo, save/restore, WebM export, WAV export, SRT export and PNG output in supported browsers.
5. Keep DUO physical two-device acceptance and owner visual/accessibility review as separate human gates. Browser CI does not establish real-device network acceptance.
6. Continue the rest of the app migration and portfolio-wide release checks. Keep main, production hosting, DNS, Pages, Cloudflare and visitor data untouched.

### Preservation and acceptance boundary

- PR #56 remains open and unmerged.
- Main remains at 3855c3527db6b5ea1d71f32cba907b728f1c86a5.
- Preserve the rollback source snapshot 4fb229efa31144272f51c03135b5de3475507421.
- The workflow correction is CI-accepted on exact code commit ebb6d42a2bde65dab729a9ce682e7de9ef0beb4d. Physical two-device validation, human visual and accessibility acceptance, merge and deployment remain separate.
- Production, Pages configuration, DNS, Cloudflare settings, custom-domain hosting and real visitor data remain untouched.


## Espen Pro 2.0 project compatibility foundation, 12 December 2026

### Exact source, branch and acceptance state

- Repository: `stelioswinters/curioid`.
- Active branch: `rebuild/curioid-2.0-foundation`.
- Exact application code head: `87191c46442dbfcc25b4b12cc3733221fff85bb8`.
- PR #56 remains open, unmerged and mergeable: https://github.com/stelioswinters/curioid/pull/56.
- Push workflow `48954326552` passed on the exact branch head: https://github.com/stelioswinters/curioid/actions/runs/48954326552.
- Pull-request workflow `48954330142` passed on the exact branch head: https://github.com/stelioswinters/curioid/actions/runs/48954330142.
- Both workflows completed all 36 steps successfully. The standard `npm run check` chain now includes `npm run check:espen-pro`, and the type/build workflow step passed in both runs.
- The full pipeline also passed combined route assembly, configured Chromium app tests, homepage, THROAT, story and Field Notes, DUO Side Room, UMBRA, offline/service-worker, IndexedDB/OPFS restore and browser restart, DUO Online invitation/moves/reconnect, all four imported games, four-viewport capture and preview artifact uploads.
- Production `main` remains `3855c3527db6b5ea1d71f32cba907b728f1c86a5`. The legacy v0.1.625 rollback snapshot remains `4fb229efa31144272f51c03135b5de3475507421`.

### Implementation added

New module: `v2/src/experiences/espen-pro-project.ts`, blob `4755caa1db990800b51d2e8959e85b4ccbeb760e`.

New contract test: `v2/scripts/verify-espen-pro-project.mjs`, blob `53212a70df04caec9c2d64099439ed10982d9f05`.

Standard check registration: `v2/package.json`, blob `00de83087ec6ed46f58b00229730e3bf22f8f36a`.

Migration plan: `v2/docs/migration/espen-pro-migration.md`, blob `54417c163e6955d135f40ca43df11344bd0a864a`.

The new standalone manifest uses stable app ID and owner `espen-pro`, a project namespace `espen-pro/projects` and a separate binary media namespace `espen-pro/media`. It declares the app as standalone with screen and camera capabilities. The catalogue has deliberately not gained a `v2Path`; the original page remains the current launch target until an actual editor page has passed browser acceptance.

The project adapter:

- Imports original Espen Pro JSON version 3 and version 4, retaining the source version in the new envelope while normalizing the editable interchange payload to version 4.
- Uses a versioned `curioid-espen-pro-project` envelope, schema version 1.
- Preserves the original 2 MiB JSON limit, 256 clip limit, 60-minute duration limit, safe canvas pixel bound, 64-keyframe clip limit, supported track/kind pairings, clip IDs, all 61 original effect IDs, and keyframe interpolation fields.
- Preserves external media names and stable media source identifiers. Imported projects mark external media as requiring explicit relinking because legacy JSON never embedded media bytes.
- Writes project records through the existing app-owned `AppStorage` contract and compare-and-put revision protection.
- Stores explicitly selected media through the shared `BinaryAssetStore` interface using the Espen Pro media owner namespace. The asset reference is content-addressed by SHA-256 and verified by the shared store when read.
- Validates the selected file's media type and 256 MiB size bound before attaching it. Media is not uploaded to a remote service.
- Exports a legacy v4 JSON project with explicit relink markers. Binary media is not embedded in that legacy JSON format.

The synthetic contract test verifies v3/v4 normalization, project bounds, malformed JSON rejection, safe IDs, unique clips and keyframes, all 61 original effect IDs, revision-protected app storage, local media attachment/retrieval, media type checks, ownership isolation and legacy JSON export. The test uses an in-memory record driver and synthetic local byte fixtures. It does not read visitor projects or real user files.

### What passed and what remains unaccepted

Exact-head CI and build acceptance is complete for this project-format and storage foundation. The existing general browser storage suite also passed its IndexedDB/OPFS, restore and browser-restart paths.

This does not yet establish a migrated Espen Pro editor, nor does the synthetic test exercise this Espen Pro service directly against real Chromium IndexedDB and OPFS. The editor UI, top-level first-party page, timeline and capture integration, media relink UI, project gallery, codec capability display, and actual browser export paths remain unfinished. Do not mark the app migrated or add its `v2Path` yet.

### Next implementation work, highest priority first

1. Build the first-party top-level `/curioid/apps/espen-pro/` editor page and mount it with ExperienceHost. Screen and webcam capture must stay in the top-level page, never an iframe.
2. Add Chromium tests that exercise the Espen Pro project service with real IndexedDB and OPFS using synthetic v3/v4 projects and synthetic video/audio/image blobs. Verify reload, content hash, relink, owner isolation, stale-write rejection and recovery.
3. Port the original editor into an isolated app bundle. Preserve multi-track editing, all 61 effects, keyframes, timeline operations, undo/redo, captions, audio processing and export behavior. Keep the visual identity close to the legacy editor while improving touch usability and resource cleanup.
4. Add explicit project create/open/save/export, media relink and missing-source recovery controls. Use the existing owner-scoped project and media services.
5. Test top-level screen capture, webcam capture, MediaRecorder WebM MIME selection, WAV, SRT and PNG output in supported Chromium browsers. Do not promise MP4 support without a tested encoder.
6. Only after the editor route and its critical flows pass browser tests should the registry gain `v2Path: "apps/espen-pro/"`. Preserve the original `espen-pro.html` path and source during the rollback period.

### Preview artifacts and preservation boundary

Push workflow artifacts:
- Combined static release preview: `16608192229`, 8,290,988 bytes.
- Responsive comparison: `16608411859`, 4,638,435 bytes.

Pull-request workflow artifacts:
- Combined static release preview: `16607927906`, 8,290,988 bytes.
- Responsive comparison: `16608222141`, 4,638,666 bytes.

These are temporary GitHub Actions preview artifacts, not the final full-source ZIP and not a production deployment.

PR #56 remains open and unmerged. `main`, production, Pages configuration, DNS, Cloudflare settings, custom-domain hosting, visitor browser storage and real visitor project data remain untouched. Human review, device acceptance, merge and deployment remain separate gates.


## Current execution checkpoint, 12 December 2026: Tethered Void and Espen Pro export acceptance

### Exact source, PR and workflow state

- Repository: `stelioswinters/curioid`.
- Active branch: `rebuild/curioid-2.0-foundation`.
- Exact current branch and PR head: `c8a1ea2a71560691c1912487ee3b1361010155e8`.
- PR #56 remains open, unmerged and mergeable: https://github.com/stelioswinters/curioid/pull/56.
- Push workflow [48984117563](https://github.com/stelioswinters/curioid/actions/runs/48984117563) and pull-request workflow [48984121373](https://github.com/stelioswinters/curioid/actions/runs/48984121373) both passed all 41 steps on this exact branch head. Neither run had a failed step.
- The successful pipelines include the source and ownership contracts, strict TypeScript/Astro validation, static build, combined route assembly, all existing app browser suites, offline/service-worker preservation, IndexedDB/OPFS restore and browser restart, DUO Online invitation/moves/reconnect, all five imported games, the Espen Pro project service, editor browser acceptance, four-viewport source/preview capture and artifact uploads.

### Tethered Void integration

- The original upload is preserved on `main` as standalone source file `tethered void.html`, added by commit `c1b8472720c0a273bb653736e512d1b423d05efa`. Do not replace the integrated 2.0 port with the raw upload.
- The 2.0 source is `v2/public/games/tethered-void.html`; its dedicated route is `v2/src/pages/apps/tethered-void/index.astro` and it uses the shared `GameFrame.astro`.
- The Games registry and homepage featured rotation include Tethered Void as the fifth imported game, alongside The Liminal Vault, Resonance, Until 05:59 and The Quiet Wing.
- The 2.0 port preserves the original core gameplay while adding accessible touch controls, mobile viewport handling, pause, sound mute and touch grapple input. The integrated file and route checks reject em dashes and external asset dependencies.
- Both exact-head pipelines passed the five-game source/route checks, desktop and phone interaction checks, and combined-static-release browser checks. Tethered Void is closed as an import/integration task unless later human visual review identifies a specific defect.

### Espen Pro integrity and editor export acceptance

- The stale editor-bundle SHA-384 pin was corrected to the exact committed `v2/public/espen-pro/espen-pro-app.js` bytes. The current editor pin is `sha384-RP9AeO6sDkVb1u5j/oAGo+0gR3WsutD6xQDtPJWnJAAa6q4bi7bGAI3SL61kuASi`.
- `v2/scripts/verify-espen-pro-project.mjs` now reads the committed editor and engine bundles and verifies both SHA-384 pins during the ordinary `check:espen-pro` source-contract stage. Both current workflows printed that the asset integrity pins match the committed bytes.
- The dedicated project-service Chromium test passed against real IndexedDB and OPFS. It imported synthetic legacy v3/v4 project structures, attached synthetic video/audio/image assets to the Espen Pro OPFS namespace, verified content hashes and owner isolation, rejected stale revisions, and recovered project records and assets after browser reload.
- The top-level editor remains a first-party page at `/curioid/apps/espen-pro/`, not an iframe. Chromium verified the 61-effect library, synthetic image import, owner-scoped save, OPFS persistence, reload/reopen and phone layout.
- The expanded editor browser test now downloads and inspects actual browser-generated exports: WebM through canvas `captureStream` and `MediaRecorder`, WAV through `OfflineAudioContext` using a valid synthetic WAV source, SRT from a real caption cue, and PNG from the editor canvas. Both push and PR workflows passed the filename, file-content/signature and non-empty output assertions.
- Push export output: WebM 28,048 bytes, WAV 273,460 bytes, SRT 142 bytes and PNG 152,786 bytes. Pull-request export output: WebM 27,347 bytes, WAV 273,460 bytes, SRT 142 bytes and PNG 152,786 bytes.
- This is browser automation acceptance with synthetic fixtures, not a physical-device export review or proof of webcam/screen permission flows. MP4 is not claimed.

### Exact-head preview artifacts

Push workflow artifacts:
- Combined static release preview: artifact `16619939663`, 8,367,875 bytes.
- Four-viewport visual comparison: artifact `16620363973`, 4,637,034 bytes.

Pull-request workflow artifacts:
- Combined static release preview: artifact `16620438715`, 8,386,433 bytes.
- Four-viewport visual comparison: artifact `16620279174`, 4,637,012 bytes.

These are temporary GitHub Actions preview artifacts. They are not the final full-source ZIP and are not a production deployment.

### Next work, highest priority first

1. Test and complete real video-file import, decode, timeline playback, trim/split and media relinking in the Espen Pro top-level editor. Current editor import acceptance includes an actual image and a valid synthetic WAV fixture; the project service separately exercises typed synthetic video/audio/image blobs. Do not equate that with full legacy video-editing parity.
2. Complete top-level screen and webcam capture capability checks and test real permission/device flows on supported physical browsers. Keep capture in the top-level page, never an iframe. Automated permission mocks do not replace device acceptance.
3. Continue legacy editor feature parity for timeline operations, all 61 effects, keyframes, undo/redo, captions, audio processing and recovery. Keep the 2.0 registry `v2Path` unset until the remaining parity and physical-browser gates pass; continue launching legacy `espen-pro.html` from the catalogue.
4. Continue remaining app-family migration, complete portfolio route/feature parity, human visual and keyboard/screen-reader review, real-device performance/memory testing, offline/update, backup/restore, owner-side hosting verification and rollback review.
5. Validate DUO Online on two physically separate devices and at least one adverse network. Chromium automation remains distinct from this gate.
6. Build a final full-source ZIP and checksum only from an exact accepted commit after release gates and explicit cutover approval.

### Preservation and release boundary

PR #56 remains open and unmerged. Do not merge this rebuild into the empty-tree production baseline or treat preview artifacts as a deployable release. Production, Pages configuration, DNS, Cloudflare settings, custom-domain hosting, visitor browser storage and real visitor data remain untouched. Human acceptance, physical-device validation, merge and deployment remain separate gates.



## Current execution checkpoint, 12 December 2026: Espen Pro timeline, motion, keyframe and overlay runtime acceptance

### Exact source, PR and workflow state

- Repository: `stelioswinters/curioid`.
- Active branch: `rebuild/curioid-2.0-foundation`.
- Exact application and test head accepted by both workflows: `b48167519f4aa71d0145ee03c3045dee50913ef6`.
- PR #56 remains open, unmerged and mergeable: https://github.com/stelioswinters/curioid/pull/56.
- Push workflow [48997066790](https://github.com/stelioswinters/curioid/actions/runs/48997066790) and pull-request workflow [48997074390](https://github.com/stelioswinters/curioid/actions/runs/48997074390) both completed all 41 steps successfully on this exact head.
- Both workflows passed repository source and ownership contracts, strict TypeScript/Astro diagnostics, static build, combined route assembly, existing app browser suites, accessibility checks, offline/service-worker preservation, IndexedDB/OPFS recovery and browser restart, DUO Online invitation/moves/reconnect, five imported games, real Espen Pro project storage, the top-level editor, four viewport capture and artifact cleanup.

### Espen Pro runtime correction

- The first-party route `/curioid/apps/espen-pro/` now loads the original editor stylesheet `v2/public/espen-pro/espen-pro.css`. The source contract asserts the route loads it and that timeline, clip, trim-handle and Minimal View rules exist.
- The editor bundle had two overlay text draw calls that passed an undefined local variable `t` instead of the actual playhead time. Applying a motion preset and seeking to the overlay caused repeated `t is not defined` browser errors. Both callout and title/lower-third rendering now receive `state.currentTime`.
- The exact SHA-384 pin in `v2/src/experiences/espen-pro.ts` was refreshed after the bundle correction. Current editor pin: `sha384-GgXIBNG+GACeWnYhM+LgjT0j2MqicPpHsMdvJyh4dEMh5OnCcAcnbEfnD1HC4Nfn`.
- `v2/scripts/verify-espen-pro-project.mjs` now guards the overlay text time arguments, the route stylesheet and timeline layout, and verifies the engine and editor SHA-384 pins against their exact committed bytes.

### Accepted Espen Pro editor browser coverage

The editor browser suite uses synthetic local media fixtures and real Chromium browser APIs. It now verifies:

- A finite-duration VP8 WebM video is imported, decoded to its 160 by 90 frame size, placed on the timeline, played, paused, split and trimmed using the real visible timeline handle.
- Split segments preserve their shared source identity and source-time offset. Project save/reopen restores the local media from owner-scoped OPFS. Legacy JSON loading followed by explicit filename-based relinking restores the same source across both split segments.
- A split clip can be dragged from Video 1 to Video 2 and back. The test verifies the timeline start/end stay unchanged, Video 2 uses `trackIndex: 1` and `mediaLayout: "pip"`, and the return to Video 1 restores full-frame layout.
- A real motion preset can be applied and undone/redone. A keyframe can be pinned with exact values: local time 1 second, X 24, Y -12, scale 1.4, rotation 15 degrees, opacity 85 percent and linear interpolation. The keyframe change also passes undo/redo.
- The SRT fixture resets the playhead to zero before creating its caption so the zero-start timestamp assertion remains independent of keyframe testing.
- Actual browser downloads are inspected for WebM, WAV, SRT and PNG output. Push output: WebM 27,791 bytes, WAV 176,444 bytes, SRT 142 bytes and PNG 152,786 bytes. PR output: WebM 27,762 bytes, WAV 176,444 bytes, SRT 142 bytes and PNG 152,786 bytes.
- Screen capture checks cover permission denial, unsupported capability, successful local recording, clip import and track cleanup. Webcam checks cover permission denial, successful stream start and track cleanup. These are deterministic Chromium API mocks, not physical-device permission acceptance.
- The first-party editor has no iframe, preserves owner-scoped local project save/reopen, and passed the 390-pixel phone layout assertion.

### Duplicate-work closure and remaining gates

- Tethered Void remains an accepted fifth imported game. Do not redo its import or replace the integrated 2.0 route with the raw uploaded source.
- Espen Pro video import/decode/playback/pause/split/trim/relink, WebM/WAV/SRT/PNG export, screen/webcam lifecycle mocks, effect application, keyframe pinning, undo/redo and Video 1/Video 2 movement are covered by exact-head Chromium acceptance above. Do not list these as unfinished or rebuild them without a concrete new defect.
- This acceptance does not complete all legacy Espen Pro parity. Continue with audio controls and processing, captions editing workflows beyond SRT output, stage drag/resize, ripple and snapping behavior, additional track arrangements and recovery edge cases. Keep any new tests focused on untested behavior.
- Real screen/camera hardware permission flows, physical-device memory/performance, two-device DUO testing and owner human visual/keyboard/screen-reader review remain separate acceptance gates. MP4 is not claimed.
- Keep Espen Pro's registry `v2Path` unset and keep the original `espen-pro.html` launch and source as the rollback path until all remaining parity and physical-browser gates pass.

### Next work, highest priority first

1. Continue Espen Pro feature parity with focused browser tests and fixes for audio gain/fade/offset/voice clarity, stage drag/resize, caption editing, ripple/snap behavior and remaining multi-track combinations. Do not redo the accepted Video 1/Video 2 movement and video import/export checks.
2. Validate real screen capture and webcam permissions, device lifecycle and cleanup on supported physical browsers.
3. Continue the remaining app-family migrations and portfolio route/feature parity.
4. Complete human keyboard, screen-reader and visual review; real-device performance and memory profiling; offline/update; backup/restore; hosting and rollback verification.
5. Validate DUO Online on two physically separate devices and at least one adverse network.
6. Build a final full-source ZIP and checksum only from an exact accepted commit after release gates and explicit cutover approval.

### Preservation and release boundary

PR #56 remains open and unmerged. `main`, production, the live site, Pages configuration, DNS, Cloudflare settings, custom-domain hosting, visitor browser storage and real visitor data remain untouched. CI preview artifacts are not a deployable release. Human acceptance, physical-device validation, merge and production deployment remain separate gates.



## Current execution checkpoint, 12 December 2026: Gravity Garden migration and Espen Pro timeline parity accepted

### Exact source, PR and workflow state

- Repository: `stelioswinters/curioid`.
- Active branch: `rebuild/curioid-2.0-foundation`.
- Exact application, tests and workflow code head accepted by both workflows: `9cd96968866a44986be62c186ef3d98d7c3a68ae`.
- PR #56 remains open, unmerged and mergeable: https://github.com/stelioswinters/curioid/pull/56. Its current application head is the code head above, based on `main`.
- Push workflow `49006429802` and pull-request workflow `49006433884` both completed all 42 steps successfully on this exact code head. The push workflow's failed-job retry passed the complete job; the PR workflow passed on its first attempt.
- Both workflows passed source and ownership contracts, strict TypeScript/Astro diagnostics, static build, combined route assembly, existing app browser suites, accessibility, offline/service-worker preservation, IndexedDB/OPFS recovery and restart, DUO Online invitation/moves/reconnect, all five imported games, real Espen Pro project storage, Espen Pro editor acceptance, Gravity Garden browser acceptance, four-viewport source/preview capture and artifact upload.
- The initial push attempt encountered a 10-second synthetic-video readiness timeout in the existing Espen Pro filename-relink browser step. The PR workflow passed it and the push failed-job retry passed it. Preserve this history as an intermittent media-fixture timing issue, not as a current failure. Do not remove the video relink assertion.
- PR #56 and all production resources remain untouched. No merge, production deployment, Pages configuration change, DNS or Cloudflare change, custom-domain change, or visitor-data access has occurred.

### Verified source archive recovery

- Recovered Library file `CURIOID-v0.1.628-FINAL-GITHUB-SOURCE.zip` and its matching `.sha256` sidecar.
- The actual archive digest and sidecar agree at SHA-256 `1e4297373c0581fa62acb50f531bdd6de824297e12597b0da8439a69c0ee8fb3`. The archive contains 135 files and identifies its root site as v0.1.628.
- Treat it as a verified local candidate, not a pushed, merged or deployed release. Protected-main GitHub snapshot `4fb229efa31144272f51c03135b5de3475507421` identifies as v0.1.625. Do not claim the ZIP is an exact copy of main.
- The older REVIVAL audit's expected digest `14ce481a...` conflicts with the independently verified ZIP and sidecar. Retain the discrepancy as provenance history and use the actual digest above.
- THROAT and its Echonoise handoff are present in the current rebuild branch and have passed their source and browser suites. Older notes that THROAT is still missing are superseded.

### Espen Pro editor work accepted on this branch

Both exact-head workflows passed:
- Caption text editing, filler cleanup, Add Caption and undo/redo.
- Ripple delete scoped to the selected track and lane. Captions do not shift unrelated overlays, video or audio. Video 1 ripple does not shift Video 2, and Audio 1 ripple does not shift Audio 2.
- Undo/redo for ripple deletion.
- Magnetic snap start/end nearest-edge arbitration, self-edge exclusion, 0.18-second threshold, and current-project-duration boundary.
- Unsnapped manual dragging can still extend the project.
- Imported WAV audio moves between Audio 1 and Audio 3 and back without changing its timeline range or losing its real local Blob.
- Earlier accepted coverage remains green: video import/decode/playback/pause/split/trim/relink, Video 1/Video 2 movement, WebM/WAV/SRT/PNG export, effects/keyframes, undo/redo, audio gain/fade/offset/voice clarity, stage drag/resize, top-level save/reopen, OPFS media persistence, and phone layout.
- Screen/webcam capture permissions and lifecycle are tested with deterministic Chromium mocks. Physical-device permission, hardware and listening acceptance remain open. The 61-effect library contract is checked, but not every effect has been visually reviewed.
- Keep Espen Pro's registry `v2Path` unset and its original top-level `espen-pro.html` launch/source as rollback until all remaining parity and physical-browser gates pass.

### Gravity Garden 2.0 migration accepted

The original source was recovered from the verified v0.1.628 archive's `runtime/projects/categories/projects-category-web-experiments.js`. Gravity Garden is a standalone softened-Newtonian flower-planet simulation with rotating-frame centrifugal and Coriolis effects, draggable bodies, planting, trails, pause/reset/clear-trails controls, gravity/speed/rotation/trail settings, a 20-body cap and a rare black-hole bloom that absorbs orbiting blooms. The original source has no save contract, so no legacy data is read or changed.

Committed migration files:
- `v2/src/experiences/gravity-garden.ts`: independent lifecycle-managed module, original physics behavior, local canvas renderer, cached flower sprites, grid, orbital trails, rare singularity, body cap, pointer interactions, keyboard nudge, reduced-motion startup, pause/resume and resize cleanup.
- `v2/src/pages/apps/gravity-garden/index.astro`: standalone responsive page with accessible controls, original-edition fallback, phone layout and simulation help.
- `v2/src/scripts/gravity-garden-page.ts`: first-party host mount and page lifecycle.
- `v2/scripts/build-gravity-garden.mjs`: isolated Vite bundle build.
- `v2/scripts/verify-gravity-garden-browser.mjs`: desktop, phone and reduced-motion browser acceptance.
- `v2/src/data/experiences/web-experiments.json`: canonical route `apps/gravity-garden/`.
- `v2/package.json`: Gravity Garden is included in dev/build and has a dedicated browser acceptance script.
- `.github/workflows/curioid-v2-foundation.yml`: dedicated browser gate is part of the combined preview.
- `v2/docs/app-inventory/source-reconciliation.json`: source archive digest, route, owner and no-legacy-storage decision recorded.

The Gravity Garden browser suite passed in both workflows:
- Desktop route and lifecycle mount, initial seven-body field, gravity and rotation control updates, body planting, selection, keyboard nudge and pointer movement.
- Trail accumulation/clearing, pause with a stationary frame count, resume, 20-body cap and reset to seven bodies.
- 390-pixel phone layout without horizontal overflow, touch planting and touch pause.
- Reduced-motion preference starts paused and explicit user action resumes it.
- Zero browser errors during acceptance.

Strict TypeScript initially identified missing guards for bounded array access. Explicit guards and a safe palette fallback were added. The first browser run exposed a test expectation error after Add Bloom. The application correctly selected the new body; the test was reordered to verify next-bloom selection before adding, then verify the new body selection. Both final exact-head workflows passed.

### Exact-head preview artifacts

Push workflow artifacts:
- Combined static release candidate: `16630364502`, 8,380,991 bytes.
- Four-viewport visual comparison: `16630044562`, 4,636,603 bytes.

Pull-request workflow artifacts:
- Combined static release candidate: `16630407962`, 8,380,991 bytes.
- Four-viewport visual comparison: `16630796633`, 4,637,324 bytes.

These are temporary CI preview artifacts, not the final full-source GitHub ZIP and not a production deployment. They expire on 13 December 2026.

### Next work, highest priority first

1. Migrate **Impossible Objects** as the next bounded canvas Web Experiment. Port its 36 constructions, structure selector, perspective/edge/warp/depth controls, seam toggle, pointer-driven rotation and PNG export. Preserve its stable ID and legacy route as rollback, and add strict source plus desktop/phone browser acceptance. Do not substitute a static illustration.
2. Review Dream Index, Face Machine, KINETA // HYPERION and Pendulum Choir source before selecting their order. Dream Index has a 28-location notebook and locally generated sound; Face Machine has stateful face generation and a local record; KINETA has creature/physics mechanics; Pendulum Choir has audio/synchronization dependencies.
3. Continue physical-browser screen/webcam acceptance for Espen Pro and two-device DUO Online testing.
4. Complete portfolio-wide keyboard/screen-reader review, human visual/playtesting review, real-device memory/performance profiling, offline/update, backup/restore, hosting and rollback verification.
5. Produce the final full-source ZIP and checksum only from an exact accepted commit after release gates, rollback preparation and explicit production cutover approval.

### Preservation and release boundary

PR #56 remains open and unmerged. `main`, the live site and production hosting remain untouched. CI preview artifacts are temporary candidate builds, not production releases. Human acceptance, physical-device validation, merge and deployment remain separate gates.


## Current execution checkpoint, 12 December 2026: Impossible Objects and Pendulum Choir 2.0 migrations

### Exact source, branch and acceptance state

- Repository: `stelioswinters/curioid`.
- Active branch: `rebuild/curioid-2.0-foundation`.
- Exact application and browser-test commit: `143ebe7a6d60b8e01875f28a6b25b8c62df8d309`.
- PR #56: https://github.com/stelioswinters/curioid/pull/56. It remains open, unmerged and mergeable. Its base is `main` at `3855c3527db6b5ea1d71f32cba907b728f1c86a5`.
- Push workflow `49011015011` passed all 44 steps on the exact commit: https://github.com/stelioswinters/curioid/actions/runs/49011015011.
- Pull-request workflow `49011019159`, retry attempt 2, passed all 44 steps on the same exact commit: https://github.com/stelioswinters/curioid/actions/runs/49011019159.
- Both workflows passed the registry/source/storage contracts, TypeScript and Astro checks, static build, all existing app and accessibility suites, offline/service-worker preservation, IndexedDB/OPFS recovery and restart, DUO Online invitation/moves/reconnect, the three Web Experiment browser gates, all five imported games, Espen Pro project storage and top-level editor, four-viewport source/preview capture, and both release-preview artifact uploads.
- PR attempt 1 initially reproduced two intermittent test-only issues: Gravity Garden's live singularity could absorb blooms during the fill-to-20 assertion, and Espen Pro's synthetic WebM relink did not reach the decoded-frame condition within its 10-second test allowance. The Gravity Garden test now pauses physics only for the body-cap assertion. The actual simulation behavior is unchanged. The Espen Pro assertion remains strict and was not weakened; the exact same test passed in the push workflow and PR retry attempt 2.
- These are CI preview results only. `main`, production hosting, the public site, DNS, Pages configuration, visitor browser storage and real visitor data have not been merged, deployed, modified or accessed.

### Impossible Objects 2.0 migration

The app was ported from the verified v0.1.628 archive and the original `runtime/projects/categories/projects-category-web-experiments.js` source. The migration preserves all 36 original structure IDs and their individual drawing branches:

`triangle`, `stairs`, `fork`, `cube`, `bridge`, `arch`, `ladder`, `window`, `pillar`, `knot`, `helix`, `trident`, `frame`, `ring`, `fold`, `hourglass`, `spiral`, `orbit`, `nested`, `cantilever`, `stairbridge`, `levitate`, `tunnel`, `openring`, `mobius`, `infiniteframe`, `splitbridge`, `foldroom`, `stairwell`, `nesteddoors`, `suspendedcube`, `torsion`, `impossiblegate`, `looparch`, `offsettower`, `crossing`.

It also preserves the selector, perspective, edge thickness, reality warp, depth inversion, construction seams, pointer-driven rotation and original scene actions. The 2.0 route adds lifecycle-managed canvas setup and cleanup, keyboard rotation, accessible controls, phone layout and PNG download.

Key files:
- `v2/src/experiences/impossible-objects.ts`
- `v2/src/pages/apps/impossible-objects/index.astro`
- `v2/src/scripts/impossible-objects-page.ts`
- `v2/scripts/build-impossible-objects.mjs`
- `v2/scripts/verify-impossible-objects.mjs`
- `v2/scripts/verify-impossible-objects-browser.mjs`
- `v2/src/data/experiences/web-experiments.json`
- `v2/package.json`
- `.github/workflows/curioid-v2-foundation.yml`
- `v2/docs/app-inventory/source-reconciliation.json`

The canonical ID remains `impossible-objects`, with route `apps/impossible-objects/`. No persistent-data contract existed in the original app, so the module does not introduce user-data writes. The original legacy route remains available as rollback. Strict source checks and desktop/phone Chromium acceptance passed in both workflows.

### Pendulum Choir 2.0 migration

The standalone route was ported from the exact 4,149-byte original source block in the same v0.1.628 archive. The source block SHA-256 is `99d789229d538bb737349b74286d771e45bb99f1f2dfb3dec3d9564a4c2a3e0`. It preserves the original 5 to 36 pendulum count, tempo, divergence, coupling, trail length, four palettes, collective phase display, pause, reset and PNG trace export.

The 2.0 lifecycle-managed canvas adds reduced-motion startup, document-visibility suspension, device-pixel-ratio sizing, ResizeObserver cleanup, keyboard pause/reset, accessible controls and phone layout. The original block has no localStorage, AudioContext, fetch or microphone use. The 2.0 module adds no persistence or remote dependency.

Key files:
- `v2/src/experiences/pendulum-choir.ts`
- `v2/src/pages/apps/pendulum-choir/index.astro`
- `v2/src/scripts/pendulum-choir-page.ts`
- `v2/scripts/build-pendulum-choir.mjs`
- `v2/scripts/verify-pendulum-choir.mjs`
- `v2/scripts/verify-pendulum-choir-browser.mjs`
- `v2/src/data/experiences/web-experiments.json`
- `v2/package.json`
- `.github/workflows/curioid-v2-foundation.yml`
- `v2/docs/app-inventory/source-reconciliation.json`

The stable ID remains `pendulum-choir`, with primary category `web-experiments` and cross-list `listen`, not a duplicate primary entry. Its original route remains available as rollback. Strict TypeScript/source checks and desktop, phone and reduced-motion browser acceptance passed in both workflows.

### Exact-head preview artifacts

Push workflow `49011015011`:
- Combined static release candidate: artifact `16631874916`, 8,404,876 bytes, SHA-256 `915e29500f5794908a768109be381c022f122c9cf74b16d274e97bb75c5dca0a`.
- Four-viewport visual comparison: artifact `16632154751`, 4,636,661 bytes, SHA-256 `4ed19c1abe4948cea68c30c4aafa2aa5478cf2a61537958704b0e60f743f4ba9`.

Pull-request workflow `49011019159`, retry attempt 2:
- Combined static release candidate: artifact `16633075636`, 8,404,876 bytes, SHA-256 `fef785560dba73af431ddfa39e2d789bf8f47d0c4faebec875a607d431060cd5`.
- Four-viewport visual comparison: artifact `16632651909`, 4,636,644 bytes, SHA-256 `08b47e7612fa921de38097ed18c19b925e3b6bbd5d0695a212c0575876b3b66`.

The artifacts expire on 13 December 2026. They are temporary CI preview builds, not the final full-source GitHub ZIP and not a production deployment. Four-viewport capture is not a human visual review.

### Next work, highest priority first

1. Migrate **Dream Index** as the next Web Experiment. The recovered source contains 28 locations, a local notebook and visited-location state. Preserve the v3 notebook key `curioid-dream-index-fragments-v3`, perform a read-only migration from `curioid-dream-index-fragments-v2`, and retain the existing `curioid:dream-index:notebook:v1` Web Locks coordination and compare-and-set/read-back protection. Preserve corrupt/read-only storage recovery and JSON/text export. Reimplement the locally generated room-tone toggle without microphone access or remote audio dependencies. Inspect the complete source and concurrency behavior before modifying the app.
2. Then migrate **Face Machine**, after auditing its 109 KB stateful face-generation source and local record.
3. Then audit and migrate **KINETA // HYPERION**, whose source contains the larger creature and physics simulation.
4. Continue two-device DUO Online validation, physical-device screen/webcam permission acceptance for Espen Pro, portfolio-wide keyboard/screen-reader review, real-device memory/performance profiling, offline/update and backup/restore acceptance, human visual/playtesting review, and owner-side hosting verification.
5. Produce the final full-source ZIP and checksum only from an exact accepted commit after release gates, rollback preparation and explicit production cutover approval.

### Preservation and release boundary

PR #56 remains open and unmerged. `main`, the public site and production hosting remain untouched. CI preview artifacts are temporary candidate builds. Human acceptance, physical-device validation, merge and deployment remain separate gates.

