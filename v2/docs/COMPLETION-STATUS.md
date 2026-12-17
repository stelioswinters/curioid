# CURIOID 2.1 completion status

**Updated:** 17 December 2026 (Europe/Athens)  
**Repository:** [stelioswinters/curioid](https://github.com/stelioswinters/curioid)  
**Working branch:** `rebuild/curioid-2.0-foundation`  
**Review:** [PR #56](https://github.com/stelioswinters/curioid/pull/56), open and unmerged

This is the single current source of truth for what is complete and what remains. Older checkpoint notes in the development handover, architecture records and app inventory are historical unless this page explicitly confirms their status.

## Verified implementation and CI

- **Code head:** `4e84abb4c9ec0ae1a0cb86b0531000bb651db761`.
- **Exact-head push:** [workflow 50087029179](https://github.com/stelioswinters/curioid/actions/runs/50087029179), 76/76 steps passed.
- **Exact-head pull request:** [workflow 50087045884](https://github.com/stelioswinters/curioid/actions/runs/50087045884), 76/76 steps passed.
- Both workflows tested the same code SHA. The full pipeline includes registry and storage contracts, Astro type-check/build, combined legacy-route assembly, responsive homepage capture, Doors98/Sandbox, UMBRA, Field Notes, DUO, Espen Pro, all imported games, creative studios, Digital Art, GLITCHYARD and the other app-specific browser journeys.
- A documentation-only commit creates a new branch head and must pass both exact-head workflows again before the documentation revision is considered fully verified.

## Canonical inventory

| Area | Verified current count | Meaning |
|---|---:|---|
| Primary experiences | 57 | Active canonical experience registry |
| Dedicated 2.1 primary routes | 56 | Sandbox is intentionally hosted inside Doors98 |
| Nested workspace modes | 15 | Stable child identities, not extra primary experiences |
| Games category | 20 | Primary catalogue category count |
| Doors98 catalogue | 186 / 186 native | All original entries have native 2.1 launch paths |
| Doors98 pending entries | 0 | No catalogue entry remains marked legacy-only |
| Doors98 catalogue groups | 14 | The Doors98 Games group contains 27 programs |
| DUO collection | 78 games | Browser suite covers the full catalogue and profile continuity |

A native launch-path/catalogue status does not by itself prove every capability is at final parity or that the associated feature has passed human, physical-device and legacy-data acceptance.

## Completed, do not redo

- Doors98 native launch coverage for all 186 catalogue entries, including the 17-program SYSTEM group and final Work Tools, Image Room and Creative Tools batch.
- Door Census checks for 186 catalogue / 186 native / 0 pending across 14 groups; its Games group is 27/27.
- Doors98 and hosted Sandbox Chromium journey, including Key Ring, Downloads Room, Media Desk/Library, recovery and legacy C: selective import. Legacy sources remain read-only.
- Legacy C: selective import checks: bounded source fingerprints, same-size source-mutation rejection, verified destination backup, typed IndexedDB key identity, returned-key preservation, duplicate-safe re-import and source preservation.
- Synthetic Virtual PC checks: opaque-origin guest frame and private message channel, missing-engine behavior, blank-disk creation, fake-engine lifecycle, pause/resume/reset, keyboard command, screenshot, SHA-256 snapshot save/restore and Key Ring integration. This is not a real guest-OS boot.
- Espen Pro project/media persistence and top-level editor browser journeys. The current project validator rejects linked clips with missing OPFS references, incompatible MIME types, unsafe filenames and zero-byte assets.
- Sandbox placement loading is explicit: install/open/remove controls stay unavailable until the persisted placement record resolves; failed or invalid reads preserve the stored record and leave module controls read-only. The Field Notes browser helper waits for the placement read and final view instead of clicking a hidden/transitional control.
- The full 76-step workflow covers the broad application matrix. The exact-head result above supersedes older per-app notes that say a route's CI is pending where the corresponding check is present in the current workflow.

## Remaining work to reach 100%

### 1. Close demonstrated application parity gaps
- Compare Espen Pro against the protected original editor/media/export behavior and close only demonstrable missing or incorrect features. Preserve existing project records, exports, stable IDs and original source compatibility.
- Verify external WebM files without duration metadata through the safe manual-duration path; test supported capture codecs and screen/webcam behavior on real browsers.
- Review remaining experiences against their original controls, saved-state formats, import/export behavior, keyboard/touch interactions and fallback routes. The automated current-head suite is green, but this is not proof of subjective product parity for every experience.
- Human play/balance review remains open for Food Foundry and Spark Palace, plus broader hands-on game quality review.

### 2. Finish Virtual PC real-engine acceptance
- Automated synthetic-engine and sandbox checks pass.
- A real guest boot still needs owner-supplied, legally usable and mutually compatible v86 JavaScript/WASM, system BIOS, VGA BIOS and guest boot/install media. Cover CD/DVD, floppy, hard disk, secondary disk and optional extra-media combinations.
- Run on supported physical browsers/devices and record unsupported combinations. Do not claim real OS boot from the FakeV86/synthetic tests.

### 3. Complete DUO migration and network acceptance
- The automated suite exercises all 78 games, profile continuity, eligible saved-match/snapshot round-trips and synthetic reconnect paths.
- Audit remaining historical/non-eligible game snapshot and action-log formats where the source contract supports a safe transform; add per-format fixtures and verified destination read-back.
- Complete invitation, gameplay and reconnect testing on two physical devices over an adverse network.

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
- Review the current responsive screenshot artifact visually; automated four-viewport capture is not aesthetic approval.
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
