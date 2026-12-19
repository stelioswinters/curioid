# CURIOID 2.1 completion status

**Updated:** 19 December 2026 (Europe/Athens)  
**Repository:** [stelioswinters/curioid](https://github.com/stelioswinters/curioid)  
**Working branch:** `rebuild/curioid-2.0-foundation`  
**Review:** [PR #56](https://github.com/stelioswinters/curioid/pull/56), open and unmerged

This is the single current source of truth for what is complete and what remains. Older checkpoint notes in the development handover, architecture records and app inventory are historical unless this page explicitly confirms their status.

## Verified implementation and CI

- **Last fully verified code head:** `2ca74516b73ff6fcca3b1e5c59bc9606f08b103d` (`2ca7451`).
- Exact-head push workflow [50466196226](https://github.com/stelioswinters/curioid/actions/runs/50466196226) and PR workflow [50466199891](https://github.com/stelioswinters/curioid/actions/runs/50466199891) both passed **76/76** steps with zero failures on the same SHA.
- The verified head includes owner-approved import/start-fresh migrations for Borrowed Gravity, Room Remembers, One-Button Ritual, Dream Index, Museum of Almost Real Things, all three Strange Archives save owners, Field Notes, Echonoise, UMBRA and now Moth Census. Legacy sources remain unchanged; blanket visitor migration is disabled.
- The full pipeline passed registry/storage contracts, Astro type-check/build, combined legacy-route assembly, responsive capture, Doors98/Sandbox, UMBRA, Field Notes, DUO, Espen Pro, all imported games, creative studios, Digital Art, GLITCHYARD and the full app/browser matrix. It also passed real-browser IndexedDB/OPFS restore/restart paths, the Field Notes/Strange Archives axe and keyboard audit, and the 78-game DUO profile-continuity suite.
- Moth Census now has an explicit owner-approved import-or-start-fresh flow for its legacy best-score key. The migration transform is deterministic, the owner-scoped rollback snapshot is verified, destination read-back is checked, and the original source key remains unchanged. Both exact-head workflows passed its dedicated Chromium migration/play journey.
- The push run uploaded the combined static release artifact and four-viewport comparison. Combined artifact SHA-256: `8a1dd0972b0652cf92122ac64c786b1237aab5d8e0968c8ce63e2f1cf3ffd4df`; visual comparison SHA-256: `178362ea65e621f79fcdc305693ec0ac4f593cca4cd87c9e2e3d4e04d4dc7237`. These are temporary GitHub Actions artifacts, not a production deployment; visual human review remains open.
- The 19 December storage-audit repair is included in this verified head: the current 2.1 IndexedDB database and temporary health-check databases are distinguished from legacy databases, and function parameters are not resolved against unrelated file-level constants. The storage and backup gate passed in both exact-head workflows.
- PR #56 remains open and unmerged. The current `main` ref is an empty-tree checkpoint and must be reconciled with the protected recovery/deployment source before integration. No production, DNS, Cloudflare or visitor-data changes have been made.
## Owner-specific migration implementation

**Previously verified pilots**
- Borrowed Gravity: exact-key owner-approved import/start-fresh, durable rollback snapshot, source re-read, destination verification and stale-source rejection.
- Room Remembers: owner-approved import/start-fresh for `curioid-room-remembers-best`, same-owner rollback snapshot, stale-source rejection, original-key preservation and live best-score read-back.
- One-Button Ritual: owner-approved import/start-fresh for `curioid-ritual-best-chain-v4`, same-owner rollback snapshot, stale-source rejection, original-key preservation, malformed/concurrent destination protection and live best-chain persistence.
- Moth Census: owner-approved import/start-fresh for its legacy best-score key, deterministic payload transform, same-owner rollback snapshot and source-preserving destination read-back; the Chromium migration journey passes.

**Implemented and exact-head CI verified on `2ca7451`**
- Dream Index: explicit import/start-fresh for v3 current and v2 fallback notebooks, preserving merge rules and raw recovery.
- Museum of Almost Real Things: explicit import/start-fresh for saved artifact favorites, deterministic owner transform, rollback snapshot and stale/malformed-source protection.
- Strange Archives: three independent owner transforms for Atlas of Unclaimed Names, The Office of Missing Minutes and The Registry of Unreturned Doors. Each uses its own key, namespace, explicit choice and rollback snapshot.
- Field Notes: explicit owner-approved import/start-fresh for `curioid-anomaly-state-v1`, with owner-specific transform, rollback evidence, source re-read and source preservation.
- Echonoise: explicit owner-approved import/start-fresh for its eleven exact legacy keys, grouped into app-owned session, songbook, lexicon, arcade and preference records with rollback and source-preservation checks.
- UMBRA: explicit owner-approved import/start-fresh for its legacy IndexedDB project and appearance/arcade preference keys, with separate owner plans, rollback evidence and malformed/stale-source handling.
- Moth Census: explicit owner-approved import/start-fresh for the legacy best-score key, with a deterministic transform, same-owner rollback snapshot, source re-read, destination read-back and original-key preservation. The dedicated Chromium migration/play journey passed in both exact-head workflows on `2ca7451`.

Moth Census's legacy best-score migration is complete. Doors98's four arcade score owners now also use explicit import-or-start-fresh choices, verified same-owner snapshots, durable choices, destination read-back and unchanged original keys. Image Lab has byte-verified per-file original export and re-import restoration; full archive/restore of its separate Blob database remains open. The exhaustive localStorage, dynamic IndexedDB, OPFS, Blob/File and browser-handle inventory remains open; only owner-specific bounded migrations with explicit consent and rollback evidence are permitted. Blanket visitor migration remains disabled, and no real visitor dataset exists or is required.

- Doors98 Tetris, Flappy Bell, Doodle Hop and Bubble Pop require explicit Import Previous Best or Start Fresh. Each option records a same-owner recovery snapshot and durable choice, verifies destination read-back and preserves the original legacy key.
- Image Lab supports per-file original download with exact filename and bytes. Re-import restores that file, but bulk archive/restore of `curioid-creative-studios-v2` is not implemented.
- Current `main` is `8f141263aebb0f1571b0f8c90673138dd288fad3` with canonical empty tree `4b825dc642cb6eb9a060e54bf8d69288fbee4904`; PR #56 remains open and unmerged.

## Canonical inventory

| Area | Verified current count | Meaning |
|---|---:|---|
| Primary experiences | 57 | Active canonical experience registry |
| Dedicated 2.1 primary routes | 56 | Sandbox is intentionally hosted inside Doors98 |
| Nested workspace modes | 15 | Stable child identities, not extra primary experiences |
| Games category | 20 | Primary catalogue category count |
| Doors98 catalogue | 186 / 186 native | All original entries have native 2.1 launch paths |
| Doors98 pending entries | 0 | No catalogue entry remains legacy-only |
| Doors98 catalogue groups | 14 | The Doors98 Games group contains 27 programs |
| DUO collection | 78 games | Full catalogue is included in source, rules and browser acceptance |

A native launch-path/catalogue status does not by itself prove every capability is at final parity or that the associated feature has passed human, physical-device and legacy-data acceptance.

## Completed, do not redo

- Doors98 native launch coverage for all 186 catalogue entries, including the 17-program SYSTEM group and final Work Tools, Image Room and Creative Tools batch.
- Doors98 Census checks for 186 catalogue / 186 native / 0 pending across 14 groups; its Games group is 27/27.
- Doors98 and hosted Sandbox Chromium journey, including Key Ring, Downloads Room, Media Desk/Library, recovery and legacy C: selective import. Legacy sources remain read-only.
- Legacy C: selective import checks: bounded source fingerprints, same-size source-mutation rejection, verified destination backup, typed IndexedDB key identity, returned-key preservation, duplicate-safe re-import and source preservation.
- Synthetic Virtual PC policy matrix covers CD-ROM, floppy and hard-disk boot selections, optional extra media, a secondary disk, network-disabled policy, empty input, mismatched/missing extra media and the 8 MiB floppy cap.
- Virtual PC browser acceptance also checks a multi-device CD-ROM boot mapping (installer CD, secondary HDD and extra floppy), disabled network devices, the opaque-origin guest frame, pause/resume, synthetic snapshot save/restore, screenshot, keyboard command and reset. The engine is deliberately synthetic in CI; this is not a real guest-OS boot.
- Doors98 Virtual PC 2.1 host/controller and opaque-origin guest frame are integrated into the native route. Build copies the isolated guest frame into the combined static release. CI uses FakeV86 for policy and browser-bridge checks only; it does not prove real guest OS boot.
- Espen Pro project/media persistence and top-level editor browser journeys. The current project validator rejects linked clips with missing OPFS references, incompatible MIME types, unsafe filenames and zero-byte assets.
- Sandbox placement loading is explicit: install/open/remove controls stay unavailable until the persisted placement record resolves; failed or invalid reads preserve the stored record and leave module controls read-only. The Field Notes browser helper waits for the placement read and final view instead of clicking a hidden/transitional control.
- Both exact-head workflows passed all 76 steps on `cb78081`. The full suite includes the responsive four-viewport comparison and artifact upload. Automated visual capture is not human aesthetic approval, and CI does not replace physical-device, real-engine, security, human-playtesting or owner-side release checks.

## Remaining work to reach 100%

### 1. Close demonstrated application parity gaps
- Compare Espen Pro against the protected original editor/media/export behavior and close only demonstrable missing or incorrect features. Preserve existing project records, exports, stable IDs and original source compatibility.
- Verify external WebM files without duration metadata through the safe manual-duration path; test supported capture codecs and screen/webcam behavior on real browsers.
- Review remaining experiences against their original controls, saved-state formats, import/export behavior, keyboard/touch interactions and fallback routes. The automated current-head suite is green, but this is not proof of subjective product parity for every experience.
- Human play/balance review remains open for Food Foundry and Spark Palace, plus broader hands-on game quality review.

### 2. Finish Virtual PC real-engine acceptance
- Automated synthetic input-policy and multi-device mapping checks pass.
- A real guest boot still needs owner-supplied, legally usable and mutually compatible v86 JavaScript/WASM, system BIOS, VGA BIOS and guest boot/install media. Cover CD/DVD, floppy, hard disk, secondary disk and optional extra-media combinations with actual supported guest images.
- Run on supported physical browsers/devices and record unsupported combinations. Do not claim real OS boot from the FakeV86/synthetic tests.

### 3. Complete DUO multiplayer acceptance
- The automated suite enumerates all 78 games, preserves profile continuity and checks each game exposing post-action snapshot or saved-match persistence.
- Every saved-match-eligible game emitted a fixture and completed the reload/resume matrix with exact game-specific snapshot and action-count read-back.
- Legacy history records without a supported action schema remain history metadata with replay marked unavailable; unsupported actions are not fabricated into moves.
- Complete invitation, gameplay, reconnect and relay testing on two physical devices over an adverse network. Record browser versions, signaling/relay configuration, packet-loss/latency conditions and reconnect outcomes in the [release acceptance matrix](../../.github/docs/RELEASE-ACCEPTANCE-MATRIX.md).

### 4. Finish storage-owner inventory and supported data migrations
- Reconcile every app-owned localStorage key, dynamic IndexedDB database/store, OPFS path, Blob/File payload and browser file-handle boundary against the actual source owner modules.
- For each supported owner, implement only a bounded, versioned transform with synthetic fixtures, destination read-back, source-preservation checks, interrupted-write recovery and rollback evidence.
- Keep browser-bound handles, permission grants, active sessions and trust tokens as reconnect/re-authorize operations. They are not portable data.
- Automatic blanket visitor migration remains disabled. No real visitor dataset is available or required for this new site.

### 5. Complete human, accessibility and device acceptance
- Cross-app keyboard/focus, screen reader, zoom, contrast and reduced-motion review.
- Real desktop, tablet and phone testing: touch, orientation, safe areas, viewport changes, low-resource behavior and app lifecycle.
- Espen Pro screen/camera permission, capture, codec and export checks on supported physical devices.
- Food Foundry progression and Spark Palace reward balance review.

### 6. Release and cutover (owner authorization required)
- Review the responsive comparison artifact visually; automated four-viewport capture is not aesthetic approval.
- Complete independent/manual security review and CSP/SRI, asset path, cache/header, offline/update and static-hosting checks.
- Run populated synthetic backup/restore, malformed archive, interrupted restore, rollback and recovery drills. Produce the final reproducible static release and source ZIP with SHA-256.
- Reconcile the production/deployment source with the protected recovery source before any merge. The current `main` ref is `8f141263aebb0f1571b0f8c90673138dd288fad3`, whose tree is the canonical empty-tree SHA `4b825dc642cb6eb9a060e54bf8d69288fbee4904`. Do not merge PR #56 blindly into it.
- Verify the live domain, routes, assets, worker/cache behavior and headers from the owner side. The last documented legacy release marker was v0.1.621; current live delivery has not been independently confirmed here.
- Obtain explicit owner authorization before merging or deploying. PR #56 is not merged; production, DNS, Cloudflare configuration and visitor data have not been changed by this work.

## Definition of 100%

CURIOID 2.1 is complete only when all six remaining work areas above have evidence, the final exact commit passes both required workflows, the recovery and release artifacts are reproducible, production source is reconciled, owner-side live checks pass and deployment is explicitly authorized. There is no defensible single completion percentage until those acceptance gates are measured; do not substitute route counts or CI step counts for overall product completion.

## Working rules

- Continue from the live branch head, not an archived branch or historical checkpoint.
- Do not repeat the 186 Doors98 native entries or completed legacy C: import.
- Make focused code/test changes for demonstrated gaps; preserve existing app data and compatibility.
- Verify the focused change and then both full workflows on the exact new SHA.
- Update this status, `ROADMAP.txt` and `.github/DEVELOPMENT-HANDOVER.md` together after a verified batch.
- Never merge to `main` or deploy without explicit owner authorization.
