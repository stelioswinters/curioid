# CURIOID 2.1 release acceptance matrix

**Candidate:** `fe8a1ea8cccf7af74962d1b9748aadb2ca3d295c` on `rebuild/curioid-2.0-foundation`
**Review:** [PR #56](https://github.com/stelioswinters/curioid/pull/56), still open/unmerged  
**Automated acceptance:** [push 50532632225](https://github.com/stelioswinters/curioid/actions/runs/50532632225) and [PR 50532636203](https://github.com/stelioswinters/curioid/actions/runs/50532636203) both passed 76/76 steps with zero failures and zero skipped steps on this exact head.

This matrix separates automated repository acceptance from tests that require a human, owner-supplied media, physical devices or production access. CI success does not mark a manual gate complete.

## Automated evidence already recorded

| Area | Exact automated coverage | Result |
|---|---|---|
| Foundation | Source-derived catalogue, central storage/backup contracts, legacy localStorage/IndexedDB audit (90 source files; 189 distinct keys; 199 uses; 186 exact allowlisted keys; 112 unresolved localStorage arguments in 82 groups), 172-file v2 storage-owner audit, type-check, static Astro build and route assembly | Passed in both exact-head workflows |
| v2 storage ownership | 172 source files scanned; six direct owner files documented; zero unclassified direct accesses; zero missing expected owner APIs | Passed in both exact-head workflows |
| Non-portable browser handles | Downloads connection DB stores directory handles and reconnection metadata only; permissions/handles excluded from portable backup | Source contract and central backup boundary passed; real target-device reconnect remains manual |
| App journeys | Homepage modes, Doors98/Sandbox, Field Notes, UMBRA, DUO Side Room, 78 DUO games, imported games, creative studios, Digital Art, GLITCHYARD, Espen Pro and other current journeys | Passed in both exact-head workflows |
| Responsive capture | Source and candidate screenshots at four viewport sizes | Capture and assertions passed; human visual review remains open |
| Doors98 | 186/186 native catalogue launch paths, 0 pending; read-only C: selective import and Key Ring recovery | Passed |
| Doors98 score migration | Four legacy score owners choose Import Previous Best or Start Fresh; durable choice, full same-owner recovery snapshot, destination read-back and unchanged source keys | Passed in both exact-head Chromium workflows |
| Doors98 computed storage proof | Stored-list readers/mutator (16/14 callers), C: fallback writer (4), shared `safeGet` cache (79 callers/1 direct read) and both three-key icon-layout loops have complete symbol/owner contracts. The three missing exact preference keys are now inventoried. Ten computed storage expressions are source-classified across these Doors98 proofs. | Passed in both exact-head workflows; no runtime storage/data change |
| Image Lab library backup | Complete owner-scoped Blob archive/export and additive restore; SHA-256 manifest and per-image verification, clean-profile restore, exact bytes, duplicate-import idempotency and tamper rejection without partial writes | Passed in both exact-head Chromium workflows |
| Virtual PC policy | CD-ROM, floppy and hard-disk boot types; optional CD/floppy extra media; secondary disk; invalid media pairings; empty file and floppy-size rejection | Passed |
| Virtual PC browser map | Native host/controller and isolated opaque-origin guest frame; CD-ROM boot + secondary HDD + extra floppy mapping; network disabled; pause/resume; synthetic snapshot, screenshot, keyboard and reset | Passed using FakeV86 test engine only; real guest boot remains manual |
| DUO | 78 games; every action-producing snapshot-capable game; every saved-match-eligible game; per-eligible reload/resume fixtures with snapshot/action-count equality; legacy unsupported actions preserved as non-replayable history | Passed |
| Espen Pro | Top-level editor, project storage, IndexedDB/OPFS persistence, linked-media integrity and editor browser journey | Passed |
| Moth Census | Explicit owner-approved legacy best-score import/start-fresh; deterministic transform, same-owner rollback snapshot, destination read-back, original-key preservation, gameplay and reload journey | Passed in both exact-head workflows |

## Manual tests requiring owner hardware or media

### V86 / Doors98 Virtual PC

**Do not use random downloads or unlicensed guest images.** The owner must provide mutually compatible, legally usable local files and confirm the exact v86 API build.

| ID | Setup | Steps | Pass evidence |
|---|---|---|---|
| V86-01 | Compatible v86 JS/WASM, system BIOS and VGA BIOS; bootable CD image | Select CD/DVD boot, start guest, pause/resume, stop | Guest reaches expected boot/install screen; no uncaught host/guest bridge errors |
| V86-02 | Bootable floppy image plus blank HDD | Select floppy boot and HDD target; boot guest | Floppy appears as first boot device and HDD is visible to the guest |
| V86-03 | Bootable CD + secondary HDD + optional floppy | Attach all media and boot CD-first | Installer sees the target HDD and optional floppy as distinct devices |
| V86-04 | Existing supported HDD image | Select disk boot and start | Correct disk is selected; filesystem/boot behavior matches the supplied image |
| V86-05 | Saved VM snapshot for the exact engine, firmware, media and settings | Save, stop, reload page, reselect identical inputs, restore | Snapshot restores exact guest state; changed engine/media/settings are rejected |
| V86-06 | Physical desktop browser/device | Repeat start, pause/resume, screenshot, save/restore, stop and reopen | No hang/leaked frame; memory/resource use remains within device limits |

Record the engine/firmware hashes, guest media names/hashes, browser/version, device model, boot type, memory size, attached devices, result and any console errors. Keep the network disabled unless a separate security review approves an explicit guest network design.

### DUO two-device online/network matrix

Use two independent physical devices and two test accounts/usernames. Do not copy real invite secrets into issue logs.

| ID | Scenario | Steps | Pass evidence |
|---|---|---|---|
| DUO-01 | Normal invitation | Host creates invite; guest joins with correct code and username | Both peers authenticate the intended identities; same match/game/seed |
| DUO-02 | Invalid/replayed invite | Use wrong code, changed username, stale invite and repeated handshake | Rejected safely; no game action accepted before authentication |
| DUO-03 | Normal 1v1 and co-op | Play a representative public and private-state game | Actions, roles, scores and game state remain consistent |
| DUO-04 | Network interruption | Disable network briefly on host then guest; restore it | Clear disconnected state; safe reconnect/resync; no duplicate or stale actions |
| DUO-05 | Constrained network | Introduce latency, packet loss and bandwidth/backpressure | Bounded queues; no unbounded memory growth; retry/fail states visible |
| DUO-06 | Relay-only path | Test a network requiring TURN relay using temporary owner-controlled credentials | Relay connection works; credentials remain session-scoped and are never exported in profile backups |
| DUO-07 | Host/guest lifecycle | Close tab, sleep device, reload guest, then host; reconnect in each direction | No wrong-peer binding, stale match acceptance or unrecoverable UI state |
| DUO-08 | Long session | Play repeatedly with reconnects and app background/foreground transitions | No cumulative duplicate actions, profile corruption or unbounded packet queue |

Record both device/browser versions, network topology, signaling/relay settings (redact credentials), latency/loss profile, match/game IDs (non-secret), timestamps and console/network errors.

### Cross-app human and accessibility review

| ID | Scope | Test | Record |
|---|---|---|---|
| UX-01 | Homepage and all primary experience entry points | Visual hierarchy, spacing, text clipping, empty/error/loading states at desktop, laptop, tablet and phone widths | Screenshot and issue list |
| A11Y-01 | Shared shell and every interactive primary experience | Keyboard-only navigation, visible focus, logical tab order, dialogs, menus and escape/return behavior | Screen recording or test notes |
| A11Y-02 | Representative flows across all six categories | Screen-reader names/roles/status announcements and non-visual error feedback | OS, screen reader and browser versions |
| A11Y-03 | All experiences with motion/audio/animation | Reduced motion, pause/stop, mute, no autoplay and cleanup on navigation | Pass/fail per experience |
| A11Y-04 | Shared shell and content | 200% zoom, text scaling, high contrast, contrast checks and reflow | Viewport/screenshot evidence |
| DEVICE-01 | Current target desktop browser set | Mouse, keyboard, resize, reload, offline/reconnect and low-resource behavior | Browser/version/device |
| DEVICE-02 | Tablet and phone target set | Touch targets, orientation, safe areas, soft keyboard, pinch/zoom and background/resume | Device/browser and screenshots |

Mark any browser/device not physically tested as **not tested**, not passed. Keep the accepted support matrix explicit.

### Game balance and feature parity

- Food Foundry: verify the difficulty curve, economy/progression, loss recovery, pacing and whether later stages remain achievable without grind.
- Spark Palace: verify entry fees, rewards, risk/reward balance, free/practice pathways and separation of House Chips from sitewide Sparks.
- Remaining games and creative experiences: compare original controls, rules, save format, difficulty, import/export and keyboard/touch behavior. Report a concrete defect before changing accepted implementation.

### Data migration, backup and rollback

- Image Lab's complete custom Blob library archive/restore is now automated and passed in both full workflows. It remains a separate portable owner archive; the central record/OPFS backup does not silently absorb the private Blob DB.
- Sound Garden's app-owned save key has an app-level JSON export/recovery path. Confirm users export their own save before clearing browser site data.
- Downloads bridge browser directory handles and permission grants are device/profile-bound. Manual acceptance must reconnect and re-authorize on the destination browser; these values must remain excluded from portable backups.
- The legacy source audit leaves eight computed IndexedDB open arguments unresolved by static constant analysis and two descriptors without a static open call. Resolve those owner boundaries from runtime/source evidence, not guesses.



### Security, static hosting and release

- Independently review CSP, SRI hashes, worker scope/version, asset path correctness, origin isolation, frame sandboxing, message authentication, local file import limits and untrusted archive handling.
- Verify static-hosting fallback/routing, MIME types, cache headers, compression, 404 behavior, offline/update lifecycle and service-worker transition on the intended hosting provider.
- Build the combined release from the exact accepted commit; record source commit, build command/environment, artifact size and SHA-256. Rebuild twice and compare deterministic outputs or document expected nondeterministic files.
- Test backup/restore, malformed archive, interrupted restore, rollback and recovery before release.
- Verify the live domain, all routes/assets, headers, worker/cache behavior and critical journeys from the owner side.
- Reconcile the current empty-tree `main` ref with the protected recovery/deployment source before merging. Do not merge or deploy until the owner explicitly authorizes it.

## Evidence recording template

Copy this block for each manual test:

```text
Test ID:
Date/time:
Tester:
Candidate commit:
Device/model:
OS/version:
Browser/version:
Media/source hashes (if applicable):
Network conditions (if applicable):
Steps completed:
Expected result:
Actual result:
Console/network errors:
Pass / Fail / Not tested:
Issue or evidence link:
```

## Current release boundary

PR #56 remains open and unmerged. The current `main` ref is `8f141263aebb0f1571b0f8c90673138dd288fad3` and points to the canonical empty tree. The protected recovery source and production hosting must be reconciled before any merge. No production, DNS, Cloudflare, cache or visitor-data changes are authorized by this matrix.
