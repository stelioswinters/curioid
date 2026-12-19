# CURIOID 2.1 completion status

**Updated:** 19 December 2026 (Europe/Athens)  
**Repository:** [stelioswinters/curioid](https://github.com/stelioswinters/curioid)  
**Working branch:** `rebuild/curioid-2.0-foundation`  
**Review:** [PR #56](https://github.com/stelioswinters/curioid/pull/56), open and unmerged  
**Branch/source map:** [`.github/MIGRATION-RECOVERY-INDEX.md`](../../.github/MIGRATION-RECOVERY-INDEX.md)

This is the single current source of truth for what is complete and what remains. Older checkpoint notes in the development handover, architecture records and app inventory are historical unless this page explicitly confirms their status.

## Verified implementation and CI

- **Last fully verified application-code head:** `2015049255aa462b2756639bc142b0d5c087c796`.
- Exact-head push workflow [50485734208](https://github.com/stelioswinters/curioid/actions/runs/50485734208) and PR workflow [50485730401](https://github.com/stelioswinters/curioid/actions/runs/50485730401) both completed **76/76 steps with zero failures** on the same SHA.
- The full pipeline passed registry and storage contracts, the permanent v2 storage-owner audit, the legacy source audit, Astro type-check/build, Aether/OPFS recovery, combined static route assembly, responsive capture, Doors98/Sandbox, all owner-specific migrations, the DUO 78-game profile-continuity suite, real-browser IndexedDB/OPFS restore and restart tests, accessibility checks, Image Lab archive/restore, GLITCHYARD and Espen Pro.
- The v2 storage-owner audit scanned **172 source files**, identified **six direct storage-owner files**, and reported **zero unclassified accesses and zero missing expected owner APIs**. It is part of `npm run check:storage` and therefore a CI gate.
- The legacy-source scan passed on 90 protected source files with 12 legacy IndexedDB descriptors, 69 observed distinct localStorage keys, 79 observed key uses and 11 bounded dynamic localStorage key families. The 354 computed localStorage argument expressions are pinned to 14 source modules; the two largest groups have been broken down by helper/argument form in `v2/docs/migration/computed-localstorage-owner-inventory.md`. A lexical binding-aware resolver is still required to separate true dynamic keys from source-literal variables safely. Separately, all 11 bounded dynamic localStorage families have now been matched to their live source builders and owner validators; this does not close the 354 computed-call caller mapping. All eight dynamic IndexedDB open sites are source-classified and `unresolvedIndexedDbOpenArguments` is 0: one HYPNOGRAFT generic opener allowlisted to its current and legacy database names, four disposable Health Check probes, two system-backup opens guarded by `OS_BACKUP_DATABASES`, and one read-only inventory open guarded by `CURIOID_STORAGE_DATABASES`. The two HYPNOGRAFT descriptors have no static open site because their names flow through the guarded generic opener. Separately, 354 computed localStorage argument expressions remain for owner inventory; they are not unresolved IndexedDB opens. A scope-conservative correction surfaced 33 calls previously misresolved by treating function-parameter names and duplicate literal declarations as ambiguous; the full recount identifies 14 modules, including Creative Tools and Web Experiments.
- Image Lab's `curioid-creative-studios-v2` Blob database now has complete portable JSON archive/export and additive restore. The manifest and each asset are SHA-256 checked. All assets are validated before writes; identical records are skipped; conflicting IDs are remapped; existing records are never overwritten. Both exact-head Chromium workflows passed clean-profile restore, exact original-byte read-back, repeat-import idempotency and tampered-archive rejection without partial writes.
- The six direct owner files are Sound Garden (current `curioid-frequency-garden-v2` save), Doors98 (four read-only arcade score keys), Creative Studios (Image Lab Blob store and workspace-mode preferences), Downloads bridge (browser-bound directory handle store), central IndexedDB records (`curioid-v2-storage-v1`) and OPFS assets (`curioid-v2-assets`). Their backup, export and reconnect boundaries are recorded in [the storage inventory](migration/legacy-storage-inventory.md).
- Central backup covers structured records and OPFS assets. Image Lab's separate Blob database is preserved with its portable Image Lab library archive, not silently embedded in central backup. Downloads directory handles and permissions are browser/device-bound and must be reconnected/re-authorized after migration.
- The push run uploaded combined static release artifact `curioid-2.0-combined-release-2d6d2022fdbe8cbb8992571e42e566544eb741e9` (8,209,967 bytes, SHA-256 `9a8b100f384cd1a588754ce9ca6545d64268c1c5d3ee21a06fb612a4bedd8e0c`) and a four-viewport visual comparison (4,642,404 bytes, SHA-256 `1f7ae26143365650ba9428e86f2e1c8a052849ceaf2735ff6ac7c69fffda74ca`). These are temporary GitHub Actions artifacts, not a production deployment; human visual review remains open.
- PR #56 remains open and unmerged. The current `main` ref is `8f141263aebb0f1571b0f8c90673138dd288fad3`, whose tree is the canonical empty-tree SHA `4b825dc642cb6eb9a060e54bf8d69288fbee4904`. Reconcile the protected recovery/deployment source before integration. No production, DNS, Cloudflare or visitor-data changes have been made.

## Owner-specific migration implementation

- Field Notes persists `legacy-read-only-migration-v1` and `2.1-fresh` provenance markers, while reading older unmarked records as `2.0-existing`. Pending migration state hides the legacy notes from the shared API and reports discovery mode `off` until explicit owner consent; exact-head Chromium checks verify this boundary.

**Implemented and exact-head CI verified on `2d6d202`**
- Borrowed Gravity, Room Remembers and One-Button Ritual: owner-approved import/start-fresh, same-owner rollback snapshots, stale-source checks, destination read-back and original-source preservation.
- Dream Index, Museum of Almost Real Things and all three Strange Archives save owners: explicit bounded owner transforms, choices and recovery snapshots.
- Field Notes, Echonoise and UMBRA: explicit owner-approved import/start-fresh flows, with bounded transforms, source preservation and rollback evidence.
- Moth Census: explicit owner-approved import/start-fresh for the legacy best-score key, deterministic transform, same-owner snapshot and verified destination read-back.
- Doors98 arcade: four separate previous-score keys use explicit Import Previous Best or Start Fresh; durable decisions, complete recovery snapshots, destination read-back and unchanged original keys.
- Image Lab: complete library archive/export and additive restore with SHA-256 integrity, exact-byte verification, idempotent imports and tamper rejection. The separate Blob database remains distinct from central record/OPFS backup.
- Legacy sources remain preserved. Blanket visitor migration remains disabled, and no real visitor dataset exists or is required.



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

### 4. Close remaining storage-owner and recovery questions

- The permanent v2 source-owner gate now scans 172 application source files for direct localStorage/sessionStorage, IndexedDB, OPFS and browser File System APIs. It classifies six direct owner files, reports zero unclassified direct accesses and zero missing expected owner APIs, and runs inside `check:storage`.
- The legacy-source audit covers 90 protected source files and 12 legacy IndexedDB descriptors. All eight dynamic IndexedDB open sites are source-classified and `unresolvedIndexedDbOpenArguments` is 0. The two HYPNOGRAFT descriptors use the exact allowlisted generic opener. Keep the 354 computed localStorage argument expressions as a separate owner-inventory item; do not infer database names or perform blanket migrations.
- Image Lab's complete owner-scoped Blob library has a portable SHA-256 verified archive and additive restore. Test the owner workflow before clearing site data or moving profiles; this archive remains a separate export from the central structured-record/OPFS backup.
- Downloads folder directory handles and permissions are intentionally nonportable. Verify reconnect and re-authorization on the target browser/device; never serialize them as if they were normal portable records.
- Sound Garden's current save remains app-owned under `curioid-frequency-garden-v2` and has its app-level JSON export/recovery path. Creative Studio localStorage preferences store only active workspace mode, not project/image content.
- For every future owner-specific transform, retain synthetic fixtures, destination read-back, source-preservation, interrupted-write recovery and rollback evidence. Blanket visitor migration remains disabled; no real visitor dataset is available or required.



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
