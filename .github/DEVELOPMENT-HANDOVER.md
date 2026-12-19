# CURIOID 2.1 development handover

## Current migration checkpoint - 19 December 2026

- Working branch: `rebuild/curioid-2.0-foundation`.
- PR [#56](https://github.com/stelioswinters/curioid/pull/56) is open and unmerged against `main`; GitHub reports it mergeable.
- **Latest fully verified application-code head:** `f67653eba60c701b4cff153fcf63a65e87741fc1`.
- Exact-head push workflow [50504901844](https://github.com/stelioswinters/curioid/actions/runs/50504901844) and PR workflow [50504908651](https://github.com/stelioswinters/curioid/actions/runs/50504908651) both completed successfully with **76/76 steps, zero failures and zero skipped steps** on the same `head_sha`.
- Read [`.github/MIGRATION-RECOVERY-INDEX.md`](MIGRATION-RECOVERY-INDEX.md) before searching branches; it records all 86 branch tips and exact active 2.1 source, route, build and test paths.
- The green matrix includes the storage/backup contracts, full v2 storage-owner audit, Astro build, Aether/OPFS recovery, combined static route assembly, responsive capture, Doors98/Sandbox, owner-specific migrations, DUO's 78-game profile-continuity suite, browser restart/restore paths, Field Notes/Strange Archives accessibility, Image Lab archive/restore, GLITCHYARD, Digital Art and Espen Pro.
- Catalogue: 57 primary experiences, 56 dedicated 2.1 routes, 15 nested workspace modes and 20 Games entries. Doors98 is 186/186 native with 0 pending across 14 groups; DUO contains 78 games.
- **Image Lab full-library recovery:** complete owner-scoped archive/export and additive restore are implemented. The portable JSON manifest and every Blob are SHA-256 verified. Restore validates all items before writing, skips identical items, remaps conflicting IDs and does not overwrite existing data. The Chromium suite passed clean-profile restore, exact original-byte read-back, repeat-import idempotency and tamper rejection without partial writes.
- **Permanent v2 storage-owner audit:** `check:storage` scans 172 v2 source files for direct localStorage/sessionStorage, IndexedDB, OPFS, file-picker, permission, handle, write and delete APIs. It identifies six owner files with zero unclassified accesses and zero missing expected APIs. Owners are Sound Garden, Doors98 legacy score sources, Creative Studios/Image Lab plus workspace preferences, Downloads connection handles, the central record store and OPFS assets.
- The central backup covers `curioid-v2-storage-v1` records and `curioid-v2-assets` OPFS blobs. Image Lab's `curioid-creative-studios-v2` database has its own verified portable library archive and is not included silently in the central backup. Downloads' `curioid-downloads-connection-v1` database stores browser-bound directory handles and reconnection metadata; another browser profile/device requires reconnect and permission approval.
- Sound Garden's `curioid-frequency-garden-v2` is a current app-owned save with its own JSON export/recovery action. Creative Studio localStorage stores only the active workspace-mode preference. Doors98's four previous-best keys remain read-only and preserve their original values after explicit choices.
- Field Notes now persists provenance markers for explicit legacy import and fresh 2.1 creation, with a backward-compatible marker for pre-existing records. While the import/fresh decision is pending, the shared API exposes an empty note list and `off` discovery mode.
- The legacy-source scan passed on 90 source files, with 12 legacy IndexedDB descriptors, 69 observed distinct localStorage keys, 79 observed key uses and **12 bounded dynamic localStorage key families**. All eight dynamic IndexedDB open sites are source-classified and `unresolvedIndexedDbOpenArguments` is 0. The TypeScript lexical resolver leaves **173 unresolved computed/parameterized localStorage argument expressions across 11 modules**, now organized into 125 verified groups with operation, argument form, helper/callback chain, bounded callsite snippets and source lines; all 14 source-owner contracts remain active, including three zero-count modules. The parser resolves supported immutable declarations by actual lexical symbol, filters regex matches in comments/string contents and fails closed on unreviewed template placeholders. Operational release leases are excluded only for source-derived slash-delimited pathname scopes. See [the current computed localStorage owner inventory](../v2/docs/migration/computed-localstorage-owner-inventory.md). Do not describe these localStorage expressions as unresolved IndexedDB opens.
- The push run produced combined static release artifact `curioid-2.0-combined-release-2d6d2022fdbe8cbb8992571e42e566544eb741e9`, 8,209,967 bytes, SHA-256 `9a8b100f384cd1a588754ce9ca6545d64268c1c5d3ee21a06fb612a4bedd8e0c`, and visual comparison artifact `curioid-2.0-visual-comparison-2d6d2022fdbe8cbb8992571e42e566544eb741e9`, 4,642,404 bytes, SHA-256 `1f7ae26143365650ba9428e86f2e1c8a052849ceaf2735ff6ac7c69fffda74ca`. Both are temporary GitHub Actions artifacts, not a production deployment.
- Virtual PC's native host/controller and isolated opaque-origin guest frame are integrated. CI uses FakeV86 for policy and browser bridge checks only. Real guest OS boot still requires owner-supplied legally usable compatible engine, firmware and boot media, followed by physical-device acceptance.
- DUO's automated 78-game save/reload/resume/profile-continuity suite and invitation/move/reconnect browser pilot pass. Two independent physical devices and adverse-network relay/reconnect acceptance remain open.
- The current `main` ref is `8f141263aebb0f1571b0f8c90673138dd288fad3`, with canonical empty-tree tree SHA `4b825dc642cb6eb9a060e54bf8d69288fbee4904`. The CI workflow separately checks the protected legacy source snapshot; do not treat that snapshot or the empty `main` base as proof that production cutover is reconciled.
- No main merge, production deployment, DNS/Cloudflare change or visitor-data operation has occurred.

## Lexical storage resolver and fail-closed key-family validation - 19 December 2026

- Verified source head: `f67653eba60c701b4cff153fcf63a65e87741fc1`; exact-head push and PR workflows [50504901844](https://github.com/stelioswinters/curioid/actions/runs/50504901844) and [50504908651](https://github.com/stelioswinters/curioid/actions/runs/50504908651) both passed 76/76 with zero failures and zero skipped steps.
- The verifier now emits 125 diagnostic groups across the 173 residual expressions. Each group records the source file, storage method, argument form, helper/callback chain, argument and callsite snippets, and source line. This closes the missing diagnostic task, not the underlying key ownership or migration inventory.
- The TypeScript lexical resolver reduced the historical 354-candidate regex inventory to 173 unresolved argument expressions across 11 modules. All 14 source-owner contracts remain checked, including the three source modules with zero unresolved calls.
- The resolver uses AST call expressions and actual lexical symbols; only supported immutable `const` bindings are followed. Comments/string contents, parameters, mutable declarations, imports and unknown aliases are not treated as resolved keys.
- The template normalizer accepts only source-confirmed placeholders. Unknown dynamic fragments become `!CURIOID_UNVERIFIED_DYNAMIC!`; a regression test proves that an unknown suffix cannot pass the local-service key pattern. The update-prompt and active-release operational exclusions now accept only the current source-derived slash-delimited pathname scope and reject unknown paths.
- The complete 12-family source map and 173-call per-module residual are documented in [the computed localStorage owner inventory](../v2/docs/migration/computed-localstorage-owner-inventory.md). The largest residuals are shared OS/Doors98 (38) and projects-core (47).
- No migration code or runtime storage behavior changed in this audit batch. No visitor data, local records, main, production hosting or live site was touched.

## Current unfinished work - use the canonical matrix

1. Obtain legally usable v86 engine, firmware and guest media; perform real guest boot and physical-browser acceptance.
2. Complete DUO invitation, gameplay, relay and adverse-network reconnect acceptance on two physical devices.
3. Complete cross-app accessibility, physical-device and human product/playtesting, including Food Foundry and Spark Palace balance.
4. Verify Espen Pro feature parity against the protected original editor, especially real screen/camera capture, codecs and export on physical devices.
5. Finish independent security review and populated backup/restore/interruption/rollback drills. Continue mapping the 173 unresolved localStorage argument expressions to proven callers and finish OPFS/Blob/File/handle coverage. All 12 bounded key families and all eight dynamic IndexedDB open sites are source-classified.
6. Reconcile the protected original source and production hosting with the empty-tree `main` base, then obtain explicit owner authorization before merging or deploying.

The detailed checklist and exact evidence are maintained in [`v2/docs/COMPLETION-STATUS.md`](../v2/docs/COMPLETION-STATUS.md), [`RELEASE-ACCEPTANCE-MATRIX.md`](docs/RELEASE-ACCEPTANCE-MATRIX.md) and [`v2/docs/migration/legacy-storage-inventory.md`](../v2/docs/migration/legacy-storage-inventory.md). Do not use any older progress count below as current.

## Historical implementation log  -  provenance only

All entries below predate the current 18 December 2026 checkpoint. Their counts, branch heads and “next action” notes are archived history, not live instructions.
## Latest Doors98 continuation: 46 native paths (exact-head CI pending)

**Branch:** `rebuild/curioid-2.0-foundation`; PR #56 remains open and unmerged.  
**Base:** `648a669c1a577975add0fbe290b8f9400605ff2f` (39 native / 147 pending).  
**This batch:** seven native arcade launches, targeting 46 native / 140 pending.  
**Production:** untouched. Do not merge `main` or deploy without explicit authorization.

- Room Sweep and Minefield share Minesweeper rules. Room Sweep has a first-click safety guarantee; Minefield intentionally preserves no-guarantee behavior.
- Twin Paddle (Pong) and Wall Sweep (Breakout) use canvas animation with pause/resume frame lifecycle, bounded motion and event-listener cleanup. Pong's desk paddle is deliberately less than player speed.
- Sliding Puzzle uses legal-move-only scrambles and a separate revision-checked best-move record.
- Maze Runner uses randomized depth-first carving and a breadth-first route check, plus an owner-scoped best-step record.
- Pyramid Solitaire uses one 52-card shuffled deck, 28 tableau cards and 24 stock cards, exposes only free cards, removes kings alone and pairs ranks totalling thirteen.
- Added seven pure-rule test groups and one Chromium journey for all seven programs.
- Corrected the Memory Match persistence assertion to verify the configurable record ID, while keeping Window Pairs best moves isolated from the Memory Match record.

## Latest Doors98 batch: 39 native paths (verification correction in progress)

**Branch:** `rebuild/curioid-2.0-foundation`; PR #56 remains open and unmerged.  
**Candidate before correction:** `32cb3ac3dd970fbf2c5f755ec000217c6e09d4d5`.  
**Catalogue:** 39 native / 147 pending out of 186.
**Latest validation:** unit/static checks, source contracts and earlier visual checks ran; the full type-check stopped because the legacy verifier's explicit native-ID allowlist and count still listed 31. The next commit updates those checks and isolates the Window Pairs best record from Memory Match.
**Production:** untouched. Do not merge `main` or deploy without explicit authorization.

- Eight native programs were added together: Room Code, Simon Sequence, Reaction Test, Whack-a-Mole, Connect Four, Word Guess, Math Rush and Window Pairs.
- Window Pairs reuses the established Memory Match game rules but now writes to `native-window-pairs-best`, separate from `native-memory-match-best`.
- Room Code uses bounded random sampling with deterministic fallback so a pathological random source cannot loop forever.
- Reaction Test resets the trial counter when difficulty advances. Whack-a-Mole maintains an explicit active-round flag so pause/resume works before the first mole appears.
- Updated verifier covers all 39 native catalogue paths and the consolidated browser journeys cover all eight games.
## Current Doors98 arcade batch: 39 native paths (candidate, verification pending)

**Branch:** `rebuild/curioid-2.0-foundation`; PR #56 remains open and unmerged.  
**Candidate base:** `fe59cb2d01df09a766e75b2183724d4a706d48a7`.  
**Candidate catalogue:** 39 native / 147 pending out of 186.
**Verification:** prior exact-head workflows for the 29-program baseline passed 76/76. The 31-program candidate revealed a runtime-only verifier bug: TypeScript generic syntax was used inside `verify-doors98.mjs`. This batch replaces those statements with plain JavaScript and adds a larger eight-program test/acceptance suite. Do not call the batch complete until new exact-head push and PR workflows pass.
**Production:** untouched. Do not merge `main` or deploy without explicit authorization.

- Room Code: three unique digits, exact/near feedback, eight attempts and safe text-only logs.
- Simon Sequence: four pads, increasing playback sequence, input gating, pause-safe timeout cleanup and owner-scoped revision-checked best score.
- Reaction Test: randomized green signal, false-start recovery, recorded reaction timings, multi-trial drills and owner-scoped revision-checked best timing.
- Whack-a-Mole: 3×3 accessible target board, twenty-second shift, scoring, increasing target and pause/resume timer control.
- Connect Four: gravity-correct 6×7 board, horizontal/vertical/diagonal win detection, immediate CPU win/block and delayed CPU response.
- Word Guess: six rows of five letters, duplicate-safe exact/present/absent scoring and new round/streak controls.
- Math Rush: 45-second arithmetic drills, four unique answer choices, streak bonuses, bounded scoring and timer lifecycle.
- Window Pairs: native catalogue entry reusing the already-tested Memory Match engine and its profile-owned best-move record.
- Added pure-rule unit tests and one consolidated Chromium journey for all eight launches and controls. The tests cover the eight program routes, input validation, board dimensions, CPU response and reset behavior.
- Fixed the previous exact-head build failure by removing TypeScript-only generic type syntax from the JavaScript verifier (`Array<boolean>` and `Array<...>`).

## Previous verified baseline: Snake, Number Merge and Memory Match (29 native paths)
Exact head `25d739523ba25f91b2a275bcacdc3fa9363207fc`; both exact-head workflows passed 76/76: [push](https://github.com/stelioswinters/curioid/actions/runs/49782827619) and [PR](https://github.com/stelioswinters/curioid/actions/runs/49782835748).
## Previous batch: Lights Out and Tic-Tac-Toe (31 native paths; verification pending)

**Working branch:** `rebuild/curioid-2.0-foundation`; PR #56 remains open and unmerged.  
**Candidate commit:** `7b9a9605de70c46ea02b81fd18098400a9023858`.  
**Verification status:** the first push run stopped at the catalogue verifier because two downstream expected-count assertions still said 29 after the catalogue correctly reached 31. Both assertions are corrected in the next commit; the new candidate must pass both exact-head workflows before it is treated as verified.  
**Production:** untouched. Do not merge to `main` or deploy without explicit authorization.

- Added native Lights Out with the original 5×5 cross-toggle mechanic, solvable scramble generation, move/on counters and progressively harder circuits.
- Added native Tic-Tac-Toe with all eight win lines, player X, computer O, immediate win/block selection, centre/corner priorities, draw detection, round reset and pause-safe CPU timer cleanup.
- Added deterministic logic coverage for corner/centre toggles, solvable non-empty boards, win/draw detection, immediate CPU wins and immediate blocks.
- Added Chromium journeys for both programs, covering their native catalogue launch, board geometry, game controls and reset behavior.
- Doors98 candidate catalogue: 31 native paths / 155 explicitly pending out of 186.
- The previous exact-head baseline, commit `25d739523ba25f91b2a275bcacdc3fa9363207fc`, passed both push and PR workflows 76/76: [push](https://github.com/stelioswinters/curioid/actions/runs/49782827619) and [PR](https://github.com/stelioswinters/curioid/actions/runs/49782835748).
- No main merge, production deployment, DNS/cache modification or legacy source write was performed.

## Latest fully verified batch: Snake, Number Merge and Memory Match (29 native paths)

**Working branch:** `rebuild/curioid-2.0-foundation`; PR #56 remains open and unmerged.  
**Verified exact head:** `25d739523ba25f91b2a275bcacdc3fa9363207fc`.  
**Verification:** push run [49782827619](https://github.com/stelioswinters/curioid/actions/runs/49782827619) PASS (76/76); pull-request run [49782835748](https://github.com/stelioswinters/curioid/actions/runs/49782835748) PASS (76/76).  
**Production:** untouched. Do not merge to `main` or deploy without explicit authorization.

- Snake restores the 16×16 board, arrow/WASD and touch controls, safe direction changes, pause/restart, progressive speed and owner-scoped revision-checked best-score persistence.
- Number Merge restores the 4×4 2048-style board, one-merge-per-tile rules, no-op protection, move availability detection, touch controls and owner-scoped verified best-score persistence.
- Memory Match restores the eight-pair cabinet, unbiased shuffle, mismatch flip-back, move/pair counters, pause-safe timer handling and owner-scoped revision-checked best-result persistence.
- All three programs were added to the native Doors98 host, the protected 186-item catalogue, unit/static checks and the hosted Chromium acceptance journey.
- The full exact-head workflows passed type-check/build, all migrated browser journeys, all 78 DUO game checks, storage/OPFS recovery, responsive/reduced-motion coverage, visual capture and combined static release assembly.
- No main merge, production deployment, DNS/cache modification or legacy source write was performed.

## Latest verified batch: Doors98 offline Inbox and 25 native launch paths

**Working branch:** `rebuild/curioid-2.0-foundation`; PR #56 remains open and unmerged.  
**Verified exact head:** `9611620fd57b3db36decdc0f194d55dca5ad1d34`.  
**Verification:** push run [49609463488](https://github.com/stelioswinters/curioid/actions/runs/49609463488) PASS (76/76); pull-request run [49609477102](https://github.com/stelioswinters/curioid/actions/runs/49609477102) PASS (76/76).  
**Production:** untouched. Do not merge to `main` or deploy without explicit authorization.

- Doors98 now has 25 native 2.1 launch paths out of the protected 186-entry catalogue; 161 remain migration-pending.
- Added the original six-message Doors98 Inbox as a native, read-only local archive. It preserves the legacy sender, subject and message body text, renders all content through textContent, and explicitly states that no email account is connected. It does not claim to send, receive or sync email.
- Chromium acceptance verifies all six messages, exact sender/subject/body for a selected entry and the offline/no-account boundary.
- Previously accepted Sticky Notes, Image Viewer, Media Player and Text Workshop remain included and covered by the same full workflows.
- Both exact-head workflows passed type-check/build, Doors98/Sandbox acceptance, all 78 DUO game checks, storage/OPFS recovery, migrated app journeys, responsive/reduced-motion checks, visual capture and combined static release assembly.
- No main merge, production deployment, DNS/cache modification, or legacy source write was performed.

## Next action

Continue the remaining Doors98 program parity from the protected source catalogue. Preserve the existing Key Ring and legacy source owners; implement only real native behavior with focused Chromium coverage. Then close the explicit legacy C: recovery gate, complete native v86 parity and DUO historical-format recovery. Keep physical-device, security, rollback, recovery-baseline reconciliation and release authorization as separate gates.

## Latest verified batch: Doors98 Text Workshop and 24 native launch paths

**Working branch:** `rebuild/curioid-2.0-foundation`; PR #56 remains open and unmerged.  
**Verified exact head:** `f6f0612df7705f57d7f3f5229fc9d27aac78d09c`.  
**Verification:** push run [49605446514](https://github.com/stelioswinters/curioid/actions/runs/49605446514) PASS (76/76); pull-request run [49605464127](https://github.com/stelioswinters/curioid/actions/runs/49605464127) PASS (76/76).  
**Production:** untouched. Do not merge to `main` or deploy without explicit authorization.

- Doors98 now has 24 native 2.1 launch paths out of the protected 186-entry catalogue; 162 remain migration-pending. Catalogue counts and static allowlists agree.
- Sticky Notes has a bounded, validated local note record, read-back verification and revision-checked writes to prevent silent cross-tab overwrites. Chromium covers save, close/reopen and restored values.
- Image Viewer and Media Player are separate native launch paths over the existing owner-scoped Key Ring/UFD inspection engine. Image/audio filters are format-aware; original stored bytes are verified before preview; audio uses explicit controls and never autoplays.
- Text Workshop opens active text Keys only after SHA-256 verification, enforces a 1 MiB edit limit, and saves each revision as a unique new Key. It does not update or overwrite the selected source. Chromium confirms the source record remains present and the new OPFS asset contains the exact saved text.
- Both exact-head workflows passed type-check/build, Doors98/Sandbox acceptance, DUO 78-game regression, storage/OPFS recovery, migrated app journeys, responsive/reduced-motion checks, visual capture and combined static release assembly.
- No main merge, production deployment, DNS/cache modification, or legacy source write was performed.

## Next action

Continue the remaining Doors98 program parity from the protected source catalogue. Preserve the existing Key Ring and legacy source owners; implement only real native behavior with focused Chromium coverage. Then close the explicit legacy C: recovery gate, complete native v86 parity and DUO historical-format recovery. Keep physical-device, security, rollback, recovery-baseline reconciliation and release authorization as separate gates.

## Latest audit and repair batch

**Working branch:** `rebuild/curioid-2.0-foundation`; PR #56 remains open and unmerged.  
**Audited code head:** `6adca16aa36024ad58b402bc250d8f068faff365`.  
**Verification:** push workflow PASS (76/76); pull-request workflow PASS (76/76); Cloudflare Pages branch preview PASS.  
**Production:** untouched. Do not merge to `main` or deploy without explicit authorization.

- Repaired UNTIL 05:59 saved-clue trust boundary. Saved IDs and loop numbers are validated; display text is reconstructed from the canonical figure catalogue; dynamic clue rendering now uses text nodes, not saved HTML. Corrupt originals are preserved under a recovery key before safe normalization.
- Completed UNTIL 05:59 persistence failure handling: recovery copies are read-back verified; a failed write blocks subsequent writes; explicit WIPE SAVE clears both the primary and recovery records and checks the result before saving is re-enabled. Browser coverage includes hostile localStorage values, non-execution, recovery preservation and wipe/re-save.
- Rebuilt Liminal Vault from its intact pre-audit baseline after identifying duplicate fragments introduced during an earlier patch. The accepted document has exactly two script tags with matching closures, one terminal `</html>`, and no trailing code. This correction was committed as a clean rebuild, not hidden by weakening tests.
- Liminal Vault now reconstructs inventory and equipped relics from the canonical item catalogue, normalizes unique safe IDs and bounded values, validates set/contract progress against canonical templates, preserves invalid originals and blocks writes if recovery cannot be secured. Dynamic Workbench, Contracts and Relics UI uses DOM nodes/textContent and event listeners rather than saved values in HTML or inline handlers.
- Liminal reset/prestige now uses independent state arrays; contract generation shuffles a copy of immutable templates. Chromium covers hostile saved UID/name/description/perk/contract fields, canonical normalization, auction behavior and base-array isolation.
- Wider connection review covered the same-origin frame and message boundaries, service-worker scope, DUO HMAC peer authentication and bounded FIFO transport, owner/namespace record validation, IndexedDB compare-and-put, OPFS SHA-256 verification and Web Lock cleanup, backup manifests, Hypnograft archive recovery/locking, Pale Canopy save normalization, and Curioids parent-message validation.
- No added `eval`, `new Function`, `javascript:` URL or wildcard message target was found in the reviewed PR additions. This was a targeted source/diff and integration audit, not a claim that every line of all 387 code files was individually hand-read.
- Known frame trust boundary: `GameFrame.astro` uses same-origin unsandboxed iframes because reviewed first-party games require their own local progress storage. Only trusted first-party code belongs there. Third-party/untrusted content must use a separate origin and isolated frame.
- At this earlier audit checkpoint, Doors98 was 20 native / 166 pending. That historical status is superseded by the latest verified batch above: 24 native / 162 pending. Unfinished entries remain pending until their own native behavior and focused acceptance pass.
- No main-branch change, production deployment, DNS/cache modification, or legacy source write was performed.

## Next action

Continue the highest-priority remaining Doors98 migration item from the protected legacy catalogue, preserving original sources and existing Key Ring data. Keep unimplemented programs explicitly pending until their native behavior and focused Chromium acceptance pass. Then continue v86 parity and DUO historical-format recovery. Reconcile the recovery baseline with main only through an explicitly authorized integration plan. Keep production cutover, DNS/cache changes and deployment as separate owner-authorization gates.

## Latest verified batch: Universal File Desk native 2.1 and full regression

**Working branch:** `rebuild/curioid-2.0-foundation`; PR #56 remains open and unmerged.  
**Verified head:** `c2cd597d179bdeec2214f8c279e2ba4471c82961`.  
**Verification:** push workflow PASS (76/76); pull-request workflow PASS (76/76); Cloudflare Pages branch preview PASS.  
**Production:** untouched. Do not merge to `main` or deploy without explicit authorization.

- Added Universal File Desk as a native Doors98 program using the existing Key Ring and OPFS asset store. It reads active and returned Keys under the existing Doors98 owner namespace and does not create a parallel file store.
- Added search and file-type filters; bounded 4 KiB signature inspection; file-format/platform details; SHA-256 metadata; bounded 256 KiB text preview; non-autoplay local image/audio/video previews capped at 40 MiB; and verified original-file export.
- HTML, SVG and script content are shown as plain text, never rendered. Native binaries, installers, archives, CURIOAPP packages and WebAssembly modules are inspection-only. The implementation adds no filesystem scan, device permission, upload or background access.
- Browser acceptance passed for Key Ring listing, safe text inspection, source filter/search, verified export, and returned-Key visibility. Address Book and Espen Pro journeys also pass on the same workflows.
- The accepted run passed the complete 76-step push and 76-step pull-request suites, including type-check/build, migrated app/game journeys, DUO 78-game continuity, storage/OPFS recovery, Espen Pro editor/persistence, responsive and reduced-motion checks, static assembly and visual capture.
- Doors98 inventory is 20 native 2.1 programs / 166 explicitly pending out of 186. Do not mark the remaining catalogue complete without implementing and testing each behavior.
- OPFS reference-safe cleanup, Downloads/Key Ring persistence, Address Book CRUD and Espen Pro manual-duration lifecycle are verified. No legacy visitor data was imported; CURIOID is a new site.
- No merge, production deployment, DNS/cache modification, or legacy source write was performed.

## Next action

Continue the highest-priority remaining Doors98 migration item from the protected legacy catalogue. Inspect the legacy behavior, implement it with existing owner-scoped storage and safe browser-only capabilities, add focused Chromium coverage, and update this handover and `ROADMAP.txt` after the batch. Keep unimplemented catalogue entries explicitly pending. Then continue v86 parity and DUO historical-format recovery. Keep production cutover and recovery-baseline reconciliation as separate authorization gates.

## Latest working batch: Doors98 native Address Book and Espen Pro test lifecycle

**Working branch:** `rebuild/curioid-2.0-foundation`; PR #56 remains open and unmerged.  
**Implementation commits:** `6f435918d45e7cf3848eb38bed92f33f9b7bfcd0` and `572100796546eb2bf8198c571586e462d3253dac`.  
**Acceptance:** pending both exact-head GitHub Actions workflows on the resulting branch tip.

- Added ADDRESS BOOK as a native Doors98 2.1 program inside the existing desktop host. The catalogue remains a complete 186-entry inventory; 19 programs are now native and 167 remain explicitly migration-pending.
- Contacts are stored only under the existing `dead-interface` / `dead-interface/desktop` storage owner. The record is format-versioned, strictly validated and limited to 500 contacts. Names, email, phone, company and notes have field bounds; malformed existing records remain read-only and unchanged.
- Added safe DOM rendering, local search, create/edit/delete, explicit delete confirmation and optimistic `compareAndPut` revision checks. No contact permission, account sync, upload or external service is requested. Notes are saved without trimming user-entered line breaks or surrounding whitespace.
- Added Chromium acceptance for create, owner-bound persistence, search, edit, close/reopen recovery and confirmed deletion. Static contract checks now expect 19 native and 167 pending catalogue entries.
- Fixed the Address Book selection state and the reopen status path before acceptance. The test probe for the Espen Pro missing-WebM-duration dialog is reinstalled after page reload so the manual-duration and cancellation checks exercise the actual importer.
- The first exact-head build surfaced a stale `nativeProgramIds` allowlist
  in `verify-doors98.mjs`, which still expected Address Book to be pending.
  The implementation and catalogue counts had passed earlier checks. The
  allowlist and explicit Address Book status assertion are now corrected;
  rerun both complete workflows on the new exact head before acceptance.
- A second stale expectation was found at the end of the same static
  verifier (`migrationStatus === native-2.1` count still set to 18). It is now
  corrected to 19, and a scan confirms no 18/168 native/pending assertions
  remain in that verifier.
- Both exact-head jobs then passed type-check/build. The Address Book
  Chromium journey exposed a duplicate Playwright dialog listener: the shared
  page fixture already accepts dialogs, so the delete test now observes the
  existing handler and asserts that the expected confirmation was presented.
  Rerun both full workflows on the new exact head.
- The relevant browser journeys and exact-head workflows must pass on one identical current SHA before marking this batch verified. A Cloudflare preview check may build the branch, but it is not production.
- No merge to `main`, production deployment, live settings changes or legacy data writes were made.

## Previous working batch: Espen Pro WebM duration recovery


**Implementation parent:** `9db1c8ac8d18b29fcb0e83d36996a1e818de6209`  
**Working branch:** `rebuild/curioid-2.0-foundation`; PR #56 remains open and unmerged.  
**Acceptance:** pending focused editor Chromium test and both exact-head workflows.

- Removed the guessed 10-second fallback for media with non-finite or unavailable browser duration metadata.
- Finite browser durations remain unchanged. For WebM only, the importer now asks the user to enter a bounded 0.25-3600 second timeline length; cancel or invalid input skips that file without changing its Blob. Unknown duration on other media types is rejected rather than guessed.
- The import status explicitly confirms when a manually entered duration was used and that the original source bytes remain unchanged.
- Added a Chromium probe for an Infinity WebM duration, acceptance of 1.75 seconds, byte-for-byte source Blob comparison, and cancellation with no timeline mutation.
- Updated the exact editor-script SRI digest after a known-vector SHA-384 check.
- The legacy C: read-only preview fingerprint fix passed the 76-step PR workflow on `9db1c8a`; both exact-head push and PR workflows passed all 76 steps on `9db1c8a`.
- No main merge, live deployment, production configuration or legacy source writes were made.

## Latest working batch: Legacy C: preview fingerprint protection

**Implementation parent:** `af76326ebb005bc0c1c205259902b65bdfdb12b4`  
**Working branch:** `rebuild/curioid-2.0-foundation`; PR #56 remains open and unmerged.  
**Acceptance:** focused Chromium migration journey and both exact-head push and PR workflows passed all 76 steps on `9db1c8a`.

- Legacy C: read-only preflight now fingerprints eligible Blob content in bounded 4 MiB chunks; the final digest covers byte length, chunk size and ordered chunk digests.
- After explicit import approval, every selected source record is re-read and compared with its original preview fingerprint plus name, size, MIME, room, returned state and source folder.
- Any changed or missing source record rejects the entire selected batch before Key Ring import. The source database remains read-only and existing Key Ring state/assets are not touched by a stale preflight.
- Added Chromium coverage that swaps a source Blob for different bytes of the same size, verifies rejection and unchanged destination, then re-inspects and completes the legitimate import.
- Paint is accepted: its focused journey and both exact-head push/PR workflows passed all 76 steps on `af76326`.
- No legacy source records, `main`, production hosting, Cloudflare settings, DNS, production cache or visitor data were changed.

## Latest working batch: Doors98 native Paint

**Implementation parent:** `b18b5d158b04e6b6ac5a7556f0174ec895f54c41`  
**Working branch:** `rebuild/curioid-2.0-foundation`; PR #56 remains open and unmerged.  
**Acceptance:** focused Paint Chromium journey passed; push and pull-request workflows both passed all 76 steps on candidate head `af76326ebb005bc0c1c205259902b65bdfdb12b4`.

- Added Paint as the 18th native launch in the original 186-entry Doors98 catalogue. The remaining 168 entries stay explicitly migration-pending.
- The canvas supports pointer, touch and pen drawing, color and brush controls, undo, redo, confirmed clear, local save and explicit PNG export.
- Vector strokes are stored under the existing Doors98 owner with strict format, point-count and coordinate validation. Saves use compare-and-put; malformed or competing-tab records are preserved read-only.
- Added static contracts and a Chromium journey for drawing, persistence, undo/redo, export and close/reopen rendering.
- Sandbox remains hosted inside the single Doors98 desktop. No legacy data source, `main`, production hosting, Cloudflare settings, DNS, production cache or visitor data was changed.

Historical checkpoints below are retained as history; always use the live PR branch head and exact-head workflow runs for current status.

# CURIOID 2.1 Development Handover

## Latest working batch: Doors98 native program slice

**Source head:** `3fe865165cbee34a0cae524756a5586ae286e943`, 15 December 2026.  
**Working branch:** `rebuild/curioid-2.0-foundation`; PR #56 remains open and unmerged.

- Implemented native Calculator, Notes, Clock, World Clock, Calendar, Timer Desk, Unit Converter, Text Toolkit and JSON Workbench surfaces inside the existing Doors98 shell. The desktop remains the single host; Sandbox is still hosted inside it.
- Calculator supports digits, decimals, arithmetic, clear, sign, percent and backspace with explicit numeric operations. It does not evaluate user-provided code.
- Notes save plain text under the existing Doors98 storage owner and reload when reopened. Malformed stored notes are preserved rather than overwritten.
- Clock uses the device-local time zone. Clock and countdown intervals are stopped and resumed with the app lifecycle. Timer supports bounded duration, start, pause, resume and reset.
- The 186-entry directory remains intact. These four programs plus Downloads Room are now marked native; the other 181 entries remain migration-pending and have no fabricated launch targets.
- Added static contract checks and Chromium journeys for calculation, clock display, timer completion/pause/reset and Notes save/reopen. Exact-head GitHub Actions verification is in progress; do not call this batch accepted until both workflows pass on the final candidate SHA.
- No changes to `main`, production hosting, Cloudflare configuration, DNS, production caches or visitor data.

Historical checkpoints below are retained as history; always use the live PR branch head and exact-head workflow runs for current status.



## Latest working batch: Doors98 portable Key Ring recovery

**Checkpoint basis:** branch parent `0dca711ccff710c32b82e18375b6bee81738811f`, 15 December 2026, Europe/Athens.  
**Working branch:** `rebuild/curioid-2.0-foundation`; PR #56 remains open and unmerged.

- Extended the existing Doors98 Chromium acceptance suite. No second backup implementation or test harness was introduced.
- Existing valid-backup coverage now also checks corrupted binary data is rejected by SHA-256 validation before Key Ring metadata changes.
- Added a competing-tab/stale-revision scenario. A newer Key Ring record appears after the page loads its snapshot; restore must stop at the optimistic metadata commit and preserve the competing record.
- The successful-path suite continues to verify active and returned Keys, their binary attachments, a fresh-profile restore, download of restored bytes and duplicate-safe reimport.
- The new cases are implementation evidence only until both GitHub workflows pass on the resulting exact branch head.
- Next implementation priority remains Doors98 native program parity, then the documented legacy C: migration and v86 work. Do not relabel catalog-only program entries as migrated.
- No changes to `main`, production hosting, Cloudflare settings, DNS, caches or visitor data.

Historical checkpoints below are retained as history; always use the live PR branch head and exact-head workflow runs for current status.


**Checkpoint:** 15 December 2026, Europe/Athens  
**Repository:** `stelioswinters/curioid`  
**Active branch:** `rebuild/curioid-2.0-foundation`  
**Active PR:** [#56](https://github.com/stelioswinters/curioid/pull/56), open and unmerged  
**Current catalogue:** 57 primary experiences, six categories, 15 nested workspace modes, 20 Games entries, 56 dedicated 2.1 routes; Sandbox remains hosted inside Doors98.  
**Current imported games:** nine user-supplied standalone entries: Liminal Vault, Resonance, Until 05:59, Quiet Wing, Tethered Void, Threshold, Pale Canopy, STRATUM V and Stillwater.  
**Current verified implementation source:** `957ac77a8b1495db4bed8baac205b6cfcfd72799`. Both exact-head workflows passed 76/76 steps: push [49480956147](https://github.com/stelioswinters/curioid/actions/runs/49480956147) and PR [49480962464](https://github.com/stelioswinters/curioid/actions/runs/49480962464). This head includes the complete source/build/Chromium matrix, both explicit owner migrations (KINETA and The Room Remembers), Curioids save/collection continuity, responsive capture, combined static release assembly and visual artifacts.  
**Release state:** candidate only. PR remains open; `main`, production hosting and visitor data remain untouched. Human product, physical-device, full legacy-data migration, accessibility, security, rollback and production authorization gates remain open.
**Latest fully CI-verified application source:** `957ac77a8b1495db4bed8baac205b6cfcfd72799` (push workflow [49480956147](https://github.com/stelioswinters/curioid/actions/runs/49480956147) and PR workflow [49480962464](https://github.com/stelioswinters/curioid/actions/runs/49480962464) both passed 76/76 steps).  
**Latest implementation source:** `957ac77a8b1495db4bed8baac205b6cfcfd72799` (includes KINETA lifecycle type correction, KINETA migration acceptance and The Room Remembers migration acceptance).  
**Exact-head CI:** both exact-head push and pull-request workflows passed 76/76 steps on the same source head. Push artifacts: [combined static release](https://github.com/stelioswinters/curioid/actions/runs/49480956147/artifacts/16850693730) (7,883,139 bytes) and [four-viewport visual comparison](https://github.com/stelioswinters/curioid/actions/runs/49480956147/artifacts/16851378214) (4,641,986 bytes).

This is the sole active implementation checkpoint. Earlier source-head results remain historical evidence only. Git retains source and commit history. The 12 December checkpoint and older source-head test results remain historical evidence only. Git retains source and commit history.

## 1. Repository and release boundary

- `main` currently points to `8f141263aebb0f1571b0f8c90673138dd288fad3` (`Delete tethered void.html`, 12 December 2026 15:31 UTC). Its tree is still the canonical empty tree `4b825dc642cb6eb9a060e54bf8d69288fbee4904`. The earlier empty-tree checkpoint was `3855c3527db6b5ea1d71f32cba907b728f1c86a5`; existing main history advanced through `c1b8472720c0a273bb653736e512d1b423d05efa` before returning to an empty tree. This task did not modify or move `main`.
- Preserve the last complete GitHub source snapshot at `4fb229efa31144272f51c03135b5de3475507421` (v0.1.625) as rollback/recovery source.
- The recovered v0.1.628 Library archive contains 135 source files. Its ZIP and checksum sidecar agree at SHA-256 `1e4297373c0581fa62acb50f531bdd6de824297e12597b0da8439a69c0ee8fb3`. It is a local source candidate, not a pushed, merged or deployed release.
- The historical REVIVAL audit expected a different digest. The independently verified ZIP and sidecar digest above is authoritative for the Library archive.
- PR #56 is the sole active rebuild review. Its current base ref is `main` (the PR API base SHA is `3855c3527db6b5ea1d71f32cba907b728f1c86a5`) and its current head is the synchronized rebuild branch. Keep it open and unmerged until all applicable acceptance gates pass.
- No production merge/deployment, Pages configuration change, DNS/Cloudflare change, cache purge, visitor storage access or real visitor-data operation is part of this checkpoint.

## 2. Latest exact-head acceptance

The latest application and combined-release source head is
`955f14a8b8c4b8ab6954a99c1c0ef3de4a2533c0`.

- Push workflow [49380901414](https://github.com/stelioswinters/curioid/actions/runs/49380901414): success, 76/76 steps.
- Pull-request workflow [49380914593](https://github.com/stelioswinters/curioid/actions/runs/49380914593): success, 76/76 steps.
- Both workflows tested the same exact application source commit. The full
  desktop/phone Chromium app suite, imported-game suite, storage and recovery
  tests, keyboard/axe audits, service-worker/offline checks, static build,
  combined release assembly, responsive screenshot capture and release artifact
  uploads all completed successfully.
- The current exact-head presentation-role checks pass for 57 canonical
  experiences, 56 standalone destinations, one hosted Sandbox environment,
  one safe optional Sandbox module and 15 nested studio modes. The Games
  category contains 20 experiences.
- The nine uploaded standalone games remain distinct and retain their stable
  IDs and save ownership: The Liminal Vault, Resonance, Until 05:59,
  The Quiet Wing, Tethered Void, Threshold, Pale Canopy, STRATUM V and Stillwater.
- Spark Palace 2.1 passes its new Chromium route and wallet acceptance:
  authenticated opaque-origin MessageChannel, preserved 1,000-chip opening
  balance, one +100 House Chips claim, duplicate prevention after reload,
  untouched site Sparks and phone-width layout. Human reward balance and
  retention review remain pending.
- The build uses the committed npm lockfile and reproducible `npm ci`.
  The combined static release assembly excludes the protected
  `legacy-reference/` checkout.
- Human playtesting, physical-device review, broader accessibility review and
  owner-side hosting/release gates remain separate pending requirements.

## 3. Implemented foundation

- Astro/Vite static shell configured for `/curioid/`.
- Homepage retains CURIOID's near-black/acid-lime identity and familiar discovery flow.
- Featured cards advance in groups of four on desktop, with responsive tablet and phone layouts and no autoplay.
- Canonical registry has six discovery categories, 56 primary experiences and 15 nested studio modes, plus stable IDs, aliases, parent relationships, featured order and cross-lists.
- Typed app manifests and lifecycle host cover ownership checks, duplicate-mount prevention, pause/resume/save, abort handling, cleanup and failed-mount recovery.
- IndexedDB and OPFS storage foundations, revision-protected app writes, content-addressed asset storage, versioned backup/restore and synthetic recovery tests are implemented.
- Same-path service-worker transition and offline-preservation coverage is implemented.
- The active branch includes recent CURIOID 2.1 foundation-alignment work for
  the canonical presentation-role map, four-card featured turns, Doors98
  settings acceptance and the safe Sandbox Field Notes module placement flow.
  The foundation-alignment batch now has exact-head CI verification on the active source checkpoint.
- KINETA // HYPERION is integrated as a standalone CURIOID 2.1 experience with its original six-mode simulation, generated app entry, dedicated route, owner-scoped IndexedDB workspace and read-only legacy migration. Its exact-head unit, build and Chromium checks passed in both 47-step workflows above.

## 4. Accepted app migration scopes

Do not reopen these accepted batches without a concrete new defect or requirement:

- One-Button Ritual.
- Doors98 and the first Sandbox hosted lifecycle/storage integration slice.
- UMBRA standalone editor migration slice, including autosave and reload recovery.
- Echonoise plus THROAT integration, including shared pronunciation ownership, Voicebank Manager, Vocal Synth and four Music Arcade modes.
- Nine added standalone games: The Liminal Vault, Resonance, Until 05:59, The Quiet Wing, Tethered Void, Threshold, Pale Canopy, STRATUM V and Stillwater.
- Museum of Almost Real Things and its complete 54-object collection.
- Atlas of Unclaimed Names, The Office of Missing Minutes, The Registry of Unreturned Doors and Unbuilt Tomorrow.
- Field Notes and Room 00-59, including the DUO Side Room clue prerequisite.
- Gravity Garden, Impossible Objects and Pendulum Choir.
- Dream Index: original 28 locations, map and details, fragments, atmosphere controls, local room tone, owner-scoped notebook storage, read-only v3/v2 migration, revision-protected saves, raw-record recovery and fail-closed malformed-record handling.
- DUO Online automated session pilot: invitation, ordered 1v1 moves, snapshot recovery and reconnect. Physical-device acceptance remains open.
- Espen Pro project/storage foundation and substantial editor functionality: legacy project v3/v4 compatibility, local media attachment/relink, video import/timeline editing, keyframes/effects, audio controls, captions, snapping, undo/redo and WebM/WAV/SRT/PNG export. Full legacy parity and physical hardware acceptance remain open. Keep original `espen-pro.html` as fallback and leave its registry `v2Path` unset until acceptance.
- Face Machine: original seeded SVG generation and eye motion, mood/anatomy/eye/mouth/structure choices, live feature sculptor, drag and keyboard editing, transformations, undo/redo, specimen drawer, local 1600x1600 PNG export, owner-scoped storage and read-only migration/recovery.

### Face Machine 2.0 accepted scope

- Route: `/curioid/apps/face-machine/`.
- Stable app ID and owner: `oddity-lab`.
- Storage namespace: `oddity-lab/workspace`.
- Read-only legacy sources: `curioid-face-specimens-v2` and `curioid-face-settings-v1`.
- The original seeded face generator is preserved. Individual eye gaze and blink timing is now deterministic for the specimen seed.
- The sculptor supports selecting, dragging and adjusting feature position, width, height, skew, distortion, rotation and mirroring, with undo/redo.
- Saved specimens and settings migrate into the owner-scoped 2.0 workspace. The old localStorage keys remain byte-for-byte unchanged.
- Corrupt legacy data fails closed into read-only recovery. It is not replaced with an empty workspace.
- Chromium acceptance covered migration, generated SVG, sculpting, specimen saving, IndexedDB persistence, reload, PNG signature/export, malformed legacy recovery and phone layout.
- The original Face Machine scope remains accepted. Its browser verifier now locates the named page-level heading to avoid a strict-selector conflict with embedded inspector headings; the full 47-step workflows above passed on the updated source head.

### KINETA // HYPERION 2.1 accepted automated scope

- Route: `/curioid/apps/kineta-hyperion/`; stable experience ID remains `kineta-hyperion`.
- One coherent app preserves all six original modes: Evolution, Sandbox, Stride Trial, Cellular Life, Particles and Ecosystem.
- The original bounded fixed-step simulation, adaptive device/resource budgets, spatial indexing, visibility suspension and cleanup are retained.
- Workspace owner: `kineta-hyperion`; namespace: `kineta-hyperion/workspace`; schema version: 1.
- Read-only legacy inputs: `kineta-hyperion-champions-v1` and `kineta-hyperion-stride-record`. Migration does not remove or rewrite either original localStorage key.
- Champion and Stride Trial updates use serialized, revision-protected writes. Invalid or conflicting data fails closed into read-only recovery, with a recovery JSON download where available.
- The original route `original.html#curioid=kineta-hyperion` remains available as a compatibility fallback.
- Both exact-head 47-step workflows passed on `7fe558b00207b2f904ecfd19580855cb60663807`. Chromium acceptance covered the six modes, legacy migration, original-record preservation, champion persistence, malformed-data recovery and phone layout.

These accepted scopes do not mean every legacy app or feature has full parity. Human visual and physical-device acceptance remain separate gates.

### Food Foundry / Nourish 2.1: implemented, exact-head CI verified

- Canonical ID remains `food-alchemy`; the original route remains available as the compatibility path. The catalogue does not switch to the new preview until human feature and data parity is accepted.
- Migration reads the exact legacy v2/v1 Cookbook and theme/layout inputs without deleting or rewriting their source bytes.
- The 2.1 preview includes Discovery Lab, Pantry, 141 ingredients, 259 authored recipe pairs, custom ingredients, Kitchen Market and an independent deterministic six-service Expedition. Expedition rewards are added to the permanent Cookbook through a separate idempotent ledger.
- Recipe Library and recoverable Trash support dependent-discovery removal, saved discovery search and restoration of items, pair links and Journal history.
- Kitchen Journal, persistent Shopping List and a standalone cooking timer are implemented. The timer does not affect Market or Expedition progression.
- Desktop workspace provides shortcuts for the existing tools, structured or free icon placement, pointer drag and keyboard movement, three appearance themes, Settings and Help. Layout and appearance preferences stay in their own owner-scoped record.
- Recovery export contains Cookbook, Expedition and preferences. Import validates the whole file before writing. Restore uses revision-checked writes and a durable journal. Interrupted restores roll back before the next migration validation, and restored backup generations remain valid on reload.
- The original legacy source keys remain read-only. Cookbook, Expedition, preferences and restore journal records remain in the canonical `food-alchemy/workspace` owner namespace.
- Exact-head push and PR workflows [49102049503](https://github.com/stelioswinters/curioid/actions/runs/49102049503) and [49102054237](https://github.com/stelioswinters/curioid/actions/runs/49102054237) passed 53/53 steps each on source head `27020939a3843d06dd28076a8b21beef6da982ba`. Human balance and enjoyment playtesting remains pending.

### Threshold infinite progression: implemented, exact-head CI verified

- Stable app ID and route remain `threshold` and
  `/curioid/apps/threshold/`. Storage owner and namespace remain
  `threshold` and `threshold/workspace`; the AppStorage record envelope
  schema remains unchanged.
- Level 1 starts with numbers 1-100. Every completed level raises the maximum
  by 10. A broken sequence costs one Coherence and returns the run to Level 1
  with the range reset to 1-100. There is no final level or terminal victory.
- The deck, move validation, corridor telemetry and bot range tells scale with
  the current level. Existing anomalies recur on a 12-level cycle.
- Workspace payload v1 career fields `bestSector` and `sectorsCleared`
  normalize to v2 `bestLevel` and `levelsCleared`. Preferences, run totals,
  wins, defeats, card totals and coherence are retained. The validator fails
  closed for malformed records.
- The original standalone edition remains available as fallback.
- Focused assertions cover levels beyond the former limit, +10 progression,
  range validation, unique dealing, legacy-profile migration and reset HUD
  state. Threshold focused checks and its full browser acceptance passed in
  the exact-head 53-step push and PR workflows on
  `27020939a3843d06dd28076a8b21beef6da982ba`.

## 5. Next implementation queue

1. **Priority 3: remaining parent-studio migrations and feature parity.** The
   canonical registry contains 56 primary experiences and 15 nested modes.
   **44 primary experiences now have dedicated 2.1 routes; 12 remain.** The
   latest source-backed batch has added HYPNOGRAFT, Pocket Universe, The Last
   Corridor, Unreliable Lift, Chromatic Fossils, Organic Errors, Faultline
   Portrait, Motion Residue and Negative Space. Their original source bundles
   remain intact. Next scoped target: **Weather Studio**, migrating the
   Velvet Weather parent and its Pixel Weather nested mode together while
   preserving both stable IDs, their local visual behavior and reduced-motion
   lifecycle. After that, assess the Color Lab, Composition Studio, Image Lab
   and Vector Workshop parent bundles as a related batch. Do not duplicate
   nested mode identities as primary catalogue entries.
2. **Larger feature-parity gates.** DUO needs full 75-game parity and physical
   two-device invitation/reconnect acceptance. Food Foundry needs its
   Discovery, Market and Expedition loop completed and balanced. THROAT by
   Goaty needs the full voice/lexicon integration, direct Echonoise handoff,
   audio and export acceptance. GLITCHYARD, Aether and Espen Pro require
   complete source and feature parity before route ownership is changed.
   Sandbox remains hosted inside Doors98, not a second desktop.
3. **Human product testing.** Food Foundry needs enjoyment and balance review.
   Spark Palace needs House Chips reward, retention and replay review. DUO
   needs physical two-device play and adverse-network reconnect.
4. **Physical-device and accessibility review.** Check actual phone and tablet
   interaction, touch targets, keyboard and screen-reader behavior, zoom,
   contrast, reduced motion, real-device memory and low-end performance.
   Espen Pro also needs real screen/webcam permission and hardware capture.
5. **Backup, offline, security and release gates.** Exercise backup/restore
   across the broader site, malformed archives, interruption/restart,
   offline/update, CSP/SRI, imported files, ownership boundaries, hosting
   paths, headers, cache and rollback. Generate the final source ZIP and
   checksum only from an accepted release commit. Keep merge and production
   cutover blocked until all applicable gates pass and explicit authorization
   is given.

## 6. Open human and release gates

- DUO Online: real 1v1 invitation, gameplay and reconnect on two physically separate devices and at least one adverse network.
- Espen Pro: real screen/webcam permissions and hardware capture. Chromium mocks do not establish physical-device acceptance.
- Human visual review of the protected homepage and migrated experiences at desktop, laptop, tablet and phone sizes.
- Keyboard, screen-reader, zoom, contrast, reduced-motion and real touch review.
- Human balance and enjoyment playtesting for DUO, Spark Palace and Food Foundry.
- Exhaustive route, historical alias, app ID, data-owner, save, import/export and feature parity.
- Real-device performance and memory profiling, resource cleanup and low-end behavior.
- Documented offline scope and safe multi-tab service-worker updates.
- Backup/restore with populated synthetic records, malformed archives, interruption and restart.
- Security review for CSP, imported files, SRI and extension capabilities.
- Owner-side hosting, custom-domain, path, cache, headers and live delivery verification.
- Full-source ZIP plus matching SHA-256 from the exact accepted commit.
- Verified rollback before authorized merge and production cutover.

Do not change production hosting, DNS, Pages settings, Cloudflare, caches or visitor data until the applicable gates pass and explicit production authorization is present.

## 7. Execution policy

- Start from this handover and the highest-priority unfinished item.
- Do not reopen accepted work because a new conversation starts.
- Prefer one coherent implementation batch over repeated micro-edits.
- Run focused checks for changed areas, then the required full workflow once on the final exact batch head.
- When a workflow fails, use the actual failing log, fix the root cause once and rerun the failed job first. Require fresh exact-head acceptance after source changes.
- Do not repeat unchanged successful checks, weaken assertions or hide failures.
- Keep implemented, CI-verified, human-tested, physical-device-tested, merged, preview-deployed and production-deployed states distinct.
- Preserve IDs, routes, saves, data, source history and rollback references. Never access or rewrite real visitor data as automated acceptance.
- Before stopping, update this handover and the Library roadmap with the exact current commit, completed work, evidence, blockers and one next action. Do not create another status diary.


## User-directed quality revamp and Aura retirement, 13 December 2026

- The broad CURIOID 2.1 experience transfer was paused by the user for this quality batch. Continue from this batch before resuming the broad transfer.
- Moth Census now has clearer first-use guidance, end-of-round feedback, accuracy, a best-score readout, and keyboard aiming/counting. Existing local best-score key remains unchanged.
- Contact Sheet now appends multiple batches up to 36 images, allows individual removal, supports clearing the sheet, and reports processing/skipped-file status. Processing remains local.
- Idea Tumbler now persists its first-prototype step, includes it in copied seeds, supports loading/removing saved seeds, and exports the saved seed collection as JSON. Existing storage key and older saved records remain compatible.
- VANTA DECK is now focused on browser/device diagnostics and display/input checks. The unrelated personal check-in and duplicate text/JSON/developer utilities were removed from its UI and event handlers.
- Aura Workbench was retired from the operating-system experience bundle, internal navigation, assistant routing, adapter publishing, desktop hosting, OS/world registries, catalogue registry, presentation roles, and Aura-only styles. Its dedicated storage transaction helpers and app-owned internal workspaces (including PersonaVault, CritiqueDaemon, Release Office, Creator Workbench, and its local inbox) were removed from the active app.
- Old Aura-prefixed local-storage keys remain in the general backup/recovery allowlist only. They are not read by an active app and no visitor browser storage was accessed or deleted.
- These source changes remain on the existing rebuild branch and PR #56. No merge, production deployment, hosting, DNS, or visitor-data changes were made.
- CI, syntax, browser interaction, visual captures and static release candidate assembly passed on exact source head `27020939a3843d06dd28076a8b21beef6da982ba` in both 53-step workflows. Human visual review and physical-device acceptance remain pending.

## 8. Latest verified handover checkpoint, 13 December 2026

- Accepted application and release-package source head: `5916f5c680932fc60f57516f32093929c21fe6ce`.
- Exact push workflow: [49111571354](https://github.com/stelioswinters/curioid/actions/runs/49111571354), success, 53/53 steps.
- Exact PR workflow: [49111573028](https://github.com/stelioswinters/curioid/actions/runs/49111573028), success, 53/53 steps.
- Both workflows installed the 401-package lockfile with `npm ci --no-audit --no-fund`.
- The full static build, combined release assembly, all migrated app browser checks, storage recovery tests, responsive visual captures and final artifact uploads passed.
- The combined release artifact contains 184 entries. Its ZIP was downloaded and inspected directly: zero entries are under `legacy-reference/`. The corrected artifact is 4,548,566 bytes, compared with 8,546,299 bytes for the previous package that contained the protected comparison checkout.
- PR #56 remains open and unmerged. `main` remains `8f141263aebb0f1571b0f8c90673138dd288fad3`. No live website, hosting, DNS, Pages settings, Cloudflare, cache or visitor data was changed.
- Current application source is CI-verified. Human Food Foundry balance and enjoyment testing, physical-device/accessibility review and owner-side release checks remain pending.
- Exact next priority: human Food Foundry balance and enjoyment review, then continue the next unfinished Roadmap 6.3 item.

## 9. Release packaging and dependency determinism fixes, 13 December 2026

- The combined-release assembler now excludes the root `legacy-reference/` checkout used only for protected-source visual comparison.
- The release-assembler verifier creates a nested CI-only file under that directory and asserts it cannot appear in the deployable output. The regression test passes.
- The exact combined release artifact from source head `5916f5c680932fc60f57516f32093929c21fe6ce` was downloaded and inspected. It contains 184 entries and zero `legacy-reference/` entries.
- The incomplete workflow path filters were removed. Pushes to the active rebuild branch and pull requests targeting `main` now trigger the full workflow, including changes to root-level metadata, manifests, icons, sitemap, robots and other static assets.
- `v2/package-lock.json` is committed. It uses npm lockfile version 3 and pins 401 packages with resolved package locations and integrity hashes. Its root dependency versions match `v2/package.json`.
- The lockfile was generated using the workflow's pinned Node.js 22.23.4 environment. The one-time branch bootstrap committed it and successfully ran `npm ci`. The permanent workflow now uses `npm ci --no-audit --no-fund` and has read-only `contents: read` permissions. No persistent write-enabled dependency bootstrap remains.
- `v2/README.md` now uses `npm ci`, reflects the 56 primary experiences and 15 nested studio modes, describes 16 featured experiences in four four-card turns, and documents the explicit release exclusion.
- The quality-revamp and legacy migration state is unchanged. This batch only tightens release assembly, regression coverage, CI triggers, dependency reproducibility and project records.
- PR #56 remains the only active rebuild review, open and unmerged. `main` and the live website remain untouched.


## 10. Latest portfolio migration checkpoint, 13 December 2026

- Accepted source and combined-release commit:
  `85d5268749d189693e1306f414ea053acfd7b688`.
- Moth Census 2.1: stable ID `moth-census`, route
  `/curioid/apps/moth-census/`, owner `moth-census`, namespace
  `moth-census/records`. The original `curioid-moth-census-best` key is an
  exact allowlisted read-only source. The old route remains the compatibility
  fallback. Gameplay, keyboard/touch, reduced-motion, lifecycle cleanup,
  persistence, reload and phone layout passed its dedicated browser test.
- Contact Sheet 2.1: stable ID `contact-sheet`, route
  `/curioid/apps/contact-sheet/`. The original route remains the fallback.
  Multi-batch import, 36-image maximum, individual removal, layout controls,
  filename labels, numbering and PNG export are preserved. Image processing
  remains local, with 480 px preview edge, three concurrent decodes and a
  24 MB source limit. No file persistence, upload or source modification was
  introduced. Preview canvases are released on remove, clear and disposal.
- Both exact-head workflows passed 55/55 steps:
  push [49118541007](https://github.com/stelioswinters/curioid/actions/runs/49118541007)
  and PR [49118548254](https://github.com/stelioswinters/curioid/actions/runs/49118548254).
- The combined release artifact has 192 entries, zero
  `legacy-reference/` entries and contains both new route documents. ZIP
  size 4,566,806 bytes; SHA-256
  `780dca45b3c826697493880df3057211471a9f813a2bfd794514465464f7c2ff`.
- PR #56 remains open and unmerged. `main` remains
  `8f141263aebb0f1571b0f8c90673138dd288fad3`. No production, hosting,
  Pages, DNS, Cloudflare, cache or visitor-data changes were made.
- Exact next implementation priority: Idea Tumbler standalone 2.1 migration.
  Human Food Foundry playtesting, physical-device/accessibility review,
  Spark Palace retention, DUO two-device acceptance, Espen Pro hardware
  capture and broader release gates remain pending.


## 11. Latest portfolio migration checkpoint, 13 December 2026

- Accepted application source head:
  `147b670066c21426e9e195b49c4280fa3551a008`.
- Exact push workflow [49128605898](https://github.com/stelioswinters/curioid/actions/runs/49128605898):
  SUCCESS, 57/57 steps.
- Exact pull-request workflow [49128612058](https://github.com/stelioswinters/curioid/actions/runs/49128612058):
  SUCCESS, 57/57 steps.
- Both workflows tested the same source commit. Reproducible `npm ci`,
  strict type checking, static compilation, combined release assembly, the
  complete browser suite, four-viewport visual capture and artifact uploads
  all passed.
- The combined release artifact was downloaded and inspected. It contains
  198 entries, zero `legacy-reference/` entries, and the standalone app
  documents for Moth Census, Contact Sheet, Idea Tumbler and Sprite Sheet
  Studio. Its size is 4,590,353 bytes. Downloaded ZIP SHA-256:
  `e40a11df43d2eddabf2e62babb5ab31dc8c95c87d5e9a5d3baa88b685883ab2e`.
  It remains a release candidate and has not been deployed.

### Idea Tumbler 2.1: implemented and exact-head CI-verified

- Stable ID `idea-tumbler`, standalone route
  `/curioid/apps/idea-tumbler/`, original compatibility route retained.
- Nine local ideation methods, first-prototype and first-test steps, saved-seed
  load/remove, current seed and collection JSON export, and copyable project
  briefs are implemented.
- Original `curioid-idea-seeds-v1` remains an allowlisted read-only source.
  Older records remain compatible. New records belong to owner
  `idea-tumbler`, namespace `idea-tumbler/seeds`, with revision checks and
  cross-tab updates.
- Its focused Chromium acceptance passed in both exact-head workflows.

### Sprite Sheet Studio 2.1: implemented and exact-head CI-verified

- Stable ID `sprite-sheet-studio`, standalone route
  `/curioid/apps/sprite-sheet-studio/`, original compatibility route retained.
- Preserves six character shapes, five motion styles, fourteen palettes,
  4 to 12 frames, 2 to 18 FPS, detail control, random remix, transparent PNG
  sprite-sheet export and CSS animation output.
- Adds manual frame navigation, visible control values, mobile layout,
  reduced-motion handling, visibility-aware animation suspension and lifecycle
  cleanup.
- Drawing and export remain local. The original app has no saved-project
  contract, so no user-data migration or persistent storage was introduced.
- Unit and Chromium acceptance passed in both exact-head workflows, including
  PNG dimensions, frame controls, CSS generation, phone layout and reduced
  motion. The checks are part of `npm run check` and the full CI workflow.

### Release and next priority

- PR #56 remains open and unmerged. `main` remains
  `8f141263aebb0f1571b0f8c90673138dd288fad3`.
- No production website, hosting, Pages settings, DNS, Cloudflare, cache or
  visitor data was changed.
- Human Food Foundry and Spark Palace evaluation, DUO two-device acceptance,
  Espen Pro hardware capture, physical-device and accessibility review, and
  owner-side hosting and rollback checks remain pending.
- Exact next implementation priority: VANTA DECK standalone 2.1 migration.
  Preserve its stable identity, original diagnostic route and browser/device,
  display and input diagnostic features. Then continue remaining portfolio
  parity work.


## 12. 2.1 stability pass and exact-head verification, 13 December 2026

- Exact tested source head: `8116810082554e8e9ef82ccbc4fa428b7cf3b163`.
- Push workflow [49133568054](https://github.com/stelioswinters/curioid/actions/runs/49133568054): SUCCESS, 57/57 steps.
- Pull-request workflow [49133572989](https://github.com/stelioswinters/curioid/actions/runs/49133572989): SUCCESS, 57/57 steps.
- The recurring Espen Pro editor browser failure was a test-harness false negative. Its old probe only captured an HTML video element when a canvas draw happened. The app successfully completed the explicit relink, but the verifier could time out before a draw exposed the element.
- The verifier now captures the local HTMLVideoElement when its Blob URL is assigned through the media `src` property, then retains the real metadata and decoded-frame assertions. A failure now reports source URL, readyState, networkState, dimensions and editor status. No Espen Pro application runtime behavior was altered.
- The exact-head workflows passed the Espen Pro v3/v4 storage and OPFS recovery tests and the complete Espen Pro editor acceptance, including filename-based relink, decoded video, editor actions and local project persistence.
- Both workflows also passed reproducible dependency installation, strict type checks, static build, registry and presentation-role checks, storage recovery, the entire app/game/studio browser suite, four-viewport visual capture, combined release assembly and artifact upload.
- The combined release artifact was downloaded and inspected. It contains 198 entries, zero `legacy-reference/` entries, and all four migrated creative-tool routes (Moth Census, Contact Sheet, Idea Tumbler and Sprite Sheet Studio). ZIP size: 4,590,353 bytes. SHA-256: `a9346e894bad5b7270fdb1d37c79a01a75775bbe77e2ce4e804a2a2bfd4a4005`. It remains an un-deployed CI release candidate.
- Idea Tumbler 2.1 and Sprite Sheet Studio 2.1 remain implemented and exact-head CI-verified. Their app/browser acceptance passed again in both workflows.
- PR #56 remains open and unmerged. `main` remains `8f141263aebb0f1571b0f8c90673138dd288fad3` with the empty tree `4b825dc642cb6eb9a060e54bf8d69288fbee4904`. The PR API reports base SHA `3855c3527db6b5ea1d71f32cba907b728f1c86a5`, which has the same empty tree. No merge or production/live-site action was taken.
- Exact next implementation priority: VANTA DECK standalone 2.1 migration. Preserve its stable ID, original diagnostic route, browser/device checks, display/input diagnostics and the narrowed utility scope established by the quality revamp.
- Remaining human/platform/release gates: Food Foundry balance/enjoyment review; Spark Palace retention review; real two-device DUO invitation, gameplay and adverse-network reconnect; Espen Pro physical screen/webcam capture; physical-device/accessibility/performance checks; broader backup/restore and offline/update review; CSP/SRI/security; owner-side hosting/path/cache/header validation; source ZIP/checksum and rollback acceptance.
- No merge, live-site change, production deployment, hosting, Pages, DNS, Cloudflare, cache or visitor-data operation was made.


## 13. VANTA DECK standalone migration and exact-head verification

Checkpoint: 13 December 2026, Europe/Athens.
Product target: CURIOID 2.1.
Active branch: `rebuild/curioid-2.0-foundation`.
Active PR: #56, open and unmerged.
Exact tested source and browser-test head: `a7a4a0b5ae9e76a691e462551d533d305ab7030d`.

### VANTA DECK 2.1 implemented

- Stable experience ID `vanta-deck` retained and standalone route
  `/curioid/apps/vanta-deck/` added. The original
  `applications-tools-apps.html#vanta-deck` compatibility route remains.
- The original diagnostic engine is derived from the canonical
  `apps/creative/vanta-deck-app.js` source. The legacy asset is not rewritten,
  so its existing SRI and original runtime stay intact.
- Preserved local diagnostics: security context, browser/device capabilities,
  refresh measurement, event-loop lag, WebGPU shader/compute/readback test,
  WebGL renderer inspection, chunked CPU benchmark, display/HDR/color gamut,
  browser storage estimate and persistence state, network hints, keyboard
  event pad, display color test, text report copy/download, and explicit
  current-session reset.
- The app does not request camera, microphone or screen-capture permissions.
  It does not write localStorage, sessionStorage or IndexedDB, upload reports,
  or send diagnostic measurements to remote services.
- The standalone build adapter adds AbortController-backed event listener
  cleanup for the app lifecycle. It creates a local generated asset and leaves
  the original source bundle unchanged.
- The original quality-revamp scope, diagnostic identity and focused utility
  purpose remain intact. The catalogue registry now points to the standalone
  route.

### Exact-head verification

- Push workflow [49137414798](https://github.com/stelioswinters/curioid/actions/runs/49137414798): SUCCESS, 58/58 steps.
- Pull-request workflow [49137419066](https://github.com/stelioswinters/curioid/actions/runs/49137419066): SUCCESS, 58/58 steps.
- Both tested the same source and browser-test head.
- The VANTA standalone Chromium acceptance passed in both workflows. It exercised the complete diagnostic, display and keyboard controls, report export, confirmed Clear Session, reduced-motion behavior, narrow phone/tablet widths and no external HTTP(S) requests.
- The pre-existing VANTA legacy SRI/runtime test passed as well.
- The full app, game, storage, service-worker/offline, DUO automation, accessibility, Espen Pro editor and responsive capture suites passed in both workflows.
- The combined static release candidate was downloaded and inspected: 202 entries, zero `legacy-reference/` entries, with the VANTA standalone route and generated engine included. ZIP size: 4,605,900 bytes. SHA-256: `89cdb6035ebec880b18c6f89114db1693852586e80d4d62f29388701c5367d5a`. This is a verified CI artifact, not a production deployment.

### Next migration priority

Continue remaining portfolio migration and feature parity across the canonical 54 primary experience IDs and 15 nested modes. Select the next batch from the actual source and dependency graph, preserving stable IDs, existing routes and saved data. Do not treat human and production gates as CI-complete.

### Remaining product, platform and release gates

- Human Food Foundry balance and enjoyment review.
- Spark Palace low-maintenance retention loop review.
- DUO complete catalogue and physical two-device invite, gameplay and adverse-network reconnect acceptance.
- Espen Pro physical screen/webcam permission and hardware capture.
- Physical phone/tablet, keyboard, screen-reader, zoom, contrast, reduced-motion and low-end device performance review.
- Broader backup/restore, offline/update, CSP/SRI/security and owner-side hosting/path/cache/header validation.
- Final release ZIP/checksum, rollback acceptance and explicit production authorization.

PR #56 remains open and unmerged. `main` remains
`8f141263aebb0f1571b0f8c90673138dd288fad3`. No merge, live-site modification,
production deployment or visitor-data operation was performed.

## 14. D4RK L00P3R 2.1 standalone migration and exact-head verification

Checkpoint: 13 December 2026, Europe/Athens.
Product target: CURIOID 2.1.
Active branch: `rebuild/curioid-2.0-foundation`.
Active PR: #56, open and unmerged.
Exact application source head: `a9ec686f35fe1d00be00592e0837e64b7463ad02`.

### Implementation completed

- D4RK L00P3R is now a standalone 2.1 experience at
  `/curioid/apps/dark-looper/`. Stable ID `dark-looper`, the original
  `music-audio-apps.html#studio-looper` compatibility route, original 12
  instrument pads, 16-step sequencer, 36-sound library, tempo control,
  overdubbing and browser-local recording/download are preserved.
- The standalone adapter generates its engine from the canonical
  `apps/audio/dark-looper-app.js` source. The original source file remains
  intact. The sound picker now uses a true multi-element query for selection.
- All 19 app-owned event listeners are registered through a local
  AbortController-backed helper and removed on disposal. The previous
  page-wide EventTarget prototype patch has been removed. Disposal stops
  playback and recording, releases the audio context and stream tracks, clears
  temporary recording data and revokes temporary object URLs.
- Pause/resume controls the app audio context. The app does not persist
  session content, access localStorage/sessionStorage/IndexedDB, call remote
  services, upload audio, or request microphone, camera or screen-capture
  permissions.
- The sound picker and recording-finished dialog now set explicit visible and
  hidden display states. Browser acceptance asserts that the search input and
  recording dialog are actually visible before interaction.
- The build adapter contains no em dash characters. The CI runner is pinned
  to Ubuntu 24.04 rather than the moving ubuntu-latest image. This avoids the
  observed Ubuntu 26.04 Microsoft apt repository HTTP 403 that previously
  blocked Playwright dependency installation.

### Exact-head verification: VERIFIED

Both required full workflows tested the same exact source head
`a9ec686f35fe1d00be00592e0837e64b7463ad02`:

- Push workflow
  [49144137192](https://github.com/stelioswinters/curioid/actions/runs/49144137192):
  SUCCESS, 59/59 steps.
- Pull-request workflow
  [49144142991](https://github.com/stelioswinters/curioid/actions/runs/49144142991):
  SUCCESS, 59/59 steps.

The exact-head gates passed dependency installation, source and registry
contracts, strict Astro type checking, static build, the complete app/game
browser suite, D4RK L00P3R sequencer and sound-library acceptance, local
recording/download, reduced motion, phone/tablet layout, storage recovery,
accessibility checks, four-viewport visual capture, combined static release
assembly and artifact uploads. The combined release candidate and visual
comparison were uploaded as CI artifacts. They are not deployed releases.

### Verification labels and remaining gates

- Implemented: D4RK L00P3R standalone 2.1 scope above.
- Code and exact-head CI verified: complete on `a9ec686f35fe1d00be00592e0837e64b7463ad02`.
- Human visual review, physical-device and real-world accessibility checks:
  pending.
- Production hosting, rollback, release ZIP/checksum, merge and deployment:
  pending and separately authorized. No real visitor data was accessed or
  changed.

### Exact next implementation priority: Sound Garden 2.1

Restore Sound Garden as a standalone 2.1 experience with its four original
modes: Frequency Garden, The Listening Room, Orbit Choir and Tide Signal.
Use the retained source in
`runtime/projects/categories/projects-category-sound-motion.js` as the
feature reference. Preserve the existing stable parent/mode IDs and any
existing compatibility destinations. In particular:

- Preserve Frequency Garden's existing `curioid-frequency-garden-v2` saved
  data, Web Locks compare-before-write behavior, bounded payload validation,
  conflict/read-only state and user-controlled recovery export. Do not clear,
  rewrite or silently migrate its legacy storage.
- Preserve local-only synthesized audio and explicit user-gesture start.
  Listening Room must not request microphone input.
- Keep the four modes distinct while sharing one accessible, lifecycle-managed
  Sound Garden workspace. Avoid loading the monolithic legacy Core or global
  stylesheet as a hidden homepage dependency.
- Add source-contract, owner/data migration and focused Chromium acceptance
  for each mode, including phone widths, reduced motion and resource disposal.

After Sound Garden, continue remaining portfolio parity from the active
registry. Human Food Foundry balance/enjoyment review, Spark Palace retention
review, DUO two-device/adverse-network acceptance, Espen Pro hardware capture,
physical-device/accessibility/performance checks, broader backup/restore and
offline/update review, security/CSP/SRI, owner-side hosting/path/cache/header
validation, rollback and explicit production authorization remain pending.

PR #56 remains open and unmerged. `main` remains at
`8f141263aebb0f1571b0f8c90673138dd288fad3`. No merge, live-site modification,
production deployment, hosting, DNS, Pages, Cloudflare, cache or visitor-data
operation was performed.


### Pale Canopy 2.1 standalone game and verified checkpoint

Checkpoint: 13 December 2026, Europe/Athens.
Product target: CURIOID 2.1.
Active branch: `rebuild/curioid-2.0-foundation`.
Active PR: #56, open and unmerged.
Exact tested application source: `a5cbc3c313069171df4381ef07c0c688ea5e2682`.

Pale Canopy is COMPLETE for its 2.1 integration scope:
- Stable ID `pale-canopy`, primary category Games, standalone presentation role and route `/curioid/apps/pale-canopy/`.
- Dedicated source asset `v2/public/games/pale-canopy.html` is packaged at `games/pale-canopy.html`. The app uses the shared `GameFrame` and does not load the legacy CURIOID runtime or remote dependencies.
- Its catalogue entry is not featured, so it does not displace the four-card featured carousel.
- Original save key `pale_canopy_save_v10` is preserved without resetting or renaming user progress. Recovery includes fail-closed corrupt-save handling, exportable recovery, backups before import/reset, bounded import validation and cross-tab conflict protection.
- Existing incremental progression, skill tree, twelve run upgrades, milestones, threshold cycles, offline progress, procedural audio and canvas forest remain intact.
- Touch pan/pinch, keyboard harvesting, keyboard-operable skill nodes, accessible labels/states, hidden-tab loop pause, audio cleanup, capped mobile pixel ratio and bounded rendering are included. Rendering targets 60 FPS normally, 45 FPS on low-power/coarse-pointer devices and 30 FPS for reduced-motion preference.
- Source contracts and dedicated Chromium acceptance pass. Browser coverage includes route/asset loading, harvesting and saved progress, export/import, pre-import/reset backups, corrupt-save recovery, keyboard harvesting and skill selection, phone portrait (390x844), phone landscape (844x390), reduced-motion preference and zero page errors.

Exact-head full CI is VERIFIED on `a5cbc3c313069171df4381ef07c0c688ea5e2682`:
- Push workflow [49149746445](https://github.com/stelioswinters/curioid/actions/runs/49149746445): SUCCESS, 61/61 steps.
- Pull-request workflow [49149750973](https://github.com/stelioswinters/curioid/actions/runs/49149750973): SUCCESS, 61/61 steps.
- Both tested the same source head and passed reproducible dependency installation, source/registry/storage contracts, strict type checks, static build, app and game Chromium acceptance, Pale Canopy, responsive capture at desktop/laptop/tablet/phone, combined release assembly and artifact uploads.
- The combined release artifact contains 208 entries, including `apps/pale-canopy/index.html` and `games/pale-canopy.html`, with zero `legacy-reference/` entries.
- Downloaded CI artifact: `curioid-2.1-combined-release-a5cbc3c.zip`, 4,652,621 bytes.
- SHA-256: `872d3a49a5bd53f9509e74f8af220205f152d0fdf7c437f7d3217f780f134c15`.
- Artifact and responsive screenshots are CI release candidates, not a deployed release.

Active inventory is 55 primary experiences, including 18 Games, plus 15 nested workspace modes. It consists of 48 retained original experiences plus seven uploaded standalone games. The seven additions are The Liminal Vault, Resonance, Until 05:59, The Quiet Wing, Tethered Void, Threshold and Pale Canopy.

Exact next implementation priority: Sound Garden 2.1 standalone migration. Restore Frequency Garden, The Listening Room, Orbit Choir and Tide Signal as four distinct modes in one accessible, lifecycle-managed workspace. Preserve stable parent/mode IDs and compatibility destinations. Protect `curioid-frequency-garden-v2` data with Web Locks compare-before-write, bounded validation, conflict/read-only state and user-controlled recovery export. Listening Room remains locally synthesized and must not request microphone access. Avoid loading the monolithic legacy Core or global stylesheet as a hidden homepage dependency.

Remaining human and release gates:
- Human Food Foundry balance/enjoyment playtesting and Spark Palace retention review.
- Real two-device DUO invitation, gameplay and adverse-network reconnect.
- Espen Pro physical screen/webcam permission and hardware capture.
- Physical phone/tablet, keyboard, screen-reader, zoom, contrast, reduced-motion and real-device performance review.
- Broader backup/restore, offline/update, CSP/SRI/security and owner-side hosting/path/cache/header validation.
- Final release ZIP/checksum, rollback acceptance and explicit authorization to merge PR #56 or deploy to production.

PR #56 remains open and unmerged. `main` remains `8f141263aebb0f1571b0f8c90673138dd288fad3`. No merge, live-site modification, hosting change or production deployment was performed.

## 15. Sound Garden 2.1 standalone migration and exact-head verification

Sound Garden has one standalone 2.1 route and four distinct instrument modes.
The existing parent ID `frequency-garden` and child IDs `listening-room`,
`orbit-choir`, and `tide-signal` are unchanged. Existing child-mode URLs
continue to work through the direct `mode` query.

Frequency Garden preserves `curioid-frequency-garden-v2`, the raw-array
format, unknown plant extension fields, original Web Locks lock name and
compare-before-write contract. Payload size, plant count and field validation
remain bounded. Conflicts and corrupt values fail closed, and recovery requires
export before explicit replacement. Listening Room uses only locally
synthesized audio and never requests microphone access. Orbit Choir and Tide
Signal retain independent instruments. Audio startup is abortable across
instrument changes. Event listeners, render loops, resize observers and audio
contexts are disposed with the mode lifecycle. Hidden-tab pause,
reduced-motion pacing, capped pixel ratio, responsive layout and keyboard
operable tabs are implemented.

A prior Listening Room status-readout defect was corrected so the frequency
and tone readouts refresh on successful audio startup and visual-only fallback.
The exact current source head and both complete workflows now verify this fix.

- Tested application source: `0ed5573a6d4faf9066abea100f11b8ce9ece8c62`.
- Push workflow `49170198578`: success, 64/64 steps.
- Pull-request workflow `49170204109`: success, 64/64 steps.
- Sound Garden desktop/phone acceptance and both nested-mode browser suites
  passed in both workflows.

Human Food Foundry and Spark Palace playtesting, DUO two-device acceptance,
Espen Pro hardware capture, physical phone/tablet and accessibility review,
broader backup/restore, offline/update, CSP/SRI/security, owner-side hosting,
final ZIP/checksum, rollback and explicit production authorization remain
open.

## 16. STRATUM V 2.1 and eight-game integration

STRATUM V is registered as stable ID `stratum-v`, Games category and standalone
route `/curioid/apps/stratum-v/`. It is an experimental sound instrument, not
a score-and-level game. It preserves five relic voices, vowel formants,
Shepard/Risset depth, spatial controls, phase stages, Grain Freeze, hall space,
Mimic, Scale Grid, master gain and a four-second tape loop. The app adds
keyboard and screen-reader access, responsive touch layout, reduced-motion
pacing and lifecycle-managed audio/rendering. Tape data remains in memory; no
microphone, network, account or persistent user-data storage is introduced.

Its deterministic Brotli build adapter restores the source from four text
chunks and checks the reviewed SHA-256 plus UTF-8 byte-size invariant. The
active catalogue contains 56 primary experiences and 19 Games. STRATUM V
remains outside the featured carousel.

The eight imported standalone games are:
`liminal-vault`, `resonance`, `until-0559`, `quiet-wing`,
`tethered-void`, `threshold`, `pale-canopy`, and `stratum-v`.
The five earlier imports now carry a shared reduced-motion and
visibility/page-lifecycle support layer. Pale Canopy and Threshold retain their
specialized lifecycle and storage protections instead of receiving a duplicate
generic shim.

Exact-head verification:
- Application source: `0ed5573a6d4faf9066abea100f11b8ce9ece8c62`.
- Push workflow `49170198578` and PR workflow `49170204109` both passed
  all 64 steps.
- Presentation-role checks verify 55 standalone destinations, one hosted
  Sandbox environment, 56 primary experiences and 19 Games.
- STRATUM V Chromium acceptance passed, including five voices, accessible
  controls, tape recording/loop, FX, phone layout and reduced-motion rendering.

## 17. SPARK PALACE 2.1 standalone migration and Daily Spark

Spark Palace retains stable ID `spark-palace`, featured status and Games
category at `/curioid/apps/spark-palace/`. Its 2.1 build preserves the
original arcade, run adapter, vault artwork, Palace wallet and shared Field
Notes service. The original source documents remain unchanged.

The parent route hosts the arcade in an opaque-origin script sandbox. Its
256-bit random host token and transferred MessageChannel port are accepted only
when the child window, opaque origin, protocol, token and transferred port all
match. The bridge preserves the existing wallet, profile and expedition owners:
- `curioid-spark-palace-bankroll-v1`
- `curioid-spark-palace-profile-v1`
- `curioid-spark-palace-run-v1`

The version 1 House Chips schema, initial balance, existing transactions and
low-balance practice refill are preserved. Site Sparks remain independent and
are not read or modified by the Palace reward.

Daily Spark adds an optional +100 House Chips claim once per local calendar
day. Its versioned marker and date-scoped idempotent transaction share the
existing Palace wallet Web Lock. Both writes are verified, and the previous
wallet and marker values are restored if persistence fails. There are no
streaks, reminders, daily chores or site-wide engagement requirements.
Optional approved discoveries continue to use the shared Field Notes registry
with its original source project and explicit-trigger validation.

The 2.1 builder recalculates the generated arcade's inline-script CSP hash and
copies all required first-party assets. Source verification covers the stable
route, owner keys, wallet-channel authentication, CSP, idempotency, Field Notes
integration and Sparks isolation. Chromium acceptance covers the route and
wallet handshake, initial 1,000-chip balance, one +100 claim, duplicate
prevention after reload, untouched site Sparks and phone-width layout.

Exact-head verification:
- Application source: `0ed5573a6d4faf9066abea100f11b8ce9ece8c62`.
- Push workflow `49170198578` and PR workflow `49170204109` both passed
  all 64 steps, including the Spark Palace Chromium acceptance and combined
  release artifact assembly/uploads.
- Human reward-balance and retention playtesting remains open.

## 18. COMPLETED 2.1 FOUNDATION ALIGNMENT AND AURA CANDIDATE CLEANUP

The bounded foundation-alignment batch from Blueprint 2.4 section 21.4 and
Roadmap 6.3 section 9 is implemented and exact-head CI-verified:
- Audio & Music is the catalogue taxonomy while the existing LISTEN action
  remains unchanged.
- Basic is the default experience level. Expert is available inside the
  Settings cog and is not exposed as a permanent top-level toggle.
- Existing homepage intent buttons and time-based choices remain intact.
- The featured candidate pool contains 16 distinct experiences, arranged in
  four groups of four per desktop turn.
- The sidebar and Settings disclosures retain the primary discovery hierarchy
  and expose secondary tools without deleting their functions.
- The canonical presentation-role registry contains 56 primary experiences,
  55 standalone destinations, one hosted Sandbox environment and 15 nested
  modes. The optional Field Notes Sandbox module retains its own owner,
  route, backup/recovery and uninstall protections.
- Two orphaned Sandbox candidates, `creator-workbench` and `curioid-inbox`,
  that pointed to the retired Aura Workbench owner were removed. The verifier
  now rejects any active candidate that still points to `aura-synthesis`.
  Historical Aura provenance remains recorded; no active Aura app, route,
  candidate or data deletion was introduced.

Exact-head verification:
- Application source: `0ed5573a6d4faf9066abea100f11b8ce9ece8c62`.
- Push workflow `49170198578`: success, 64/64 steps.
- Pull-request workflow `49170204109`: success, 64/64 steps.
- Both workflows passed the role and Sandbox ownership verifier, full
  type-check/build, all migrated-app and game browser suites, storage and
  recovery checks, service-worker transition, accessibility audit, responsive
  captures, combined release assembly and exact release artifact uploads.

Next implementation priority: Priority 3, remaining parent-studio migrations
and feature parity across the 56 canonical experience IDs and 15 nested modes.
First scoped candidate is Weather Studio, preserving Velvet Weather and its
Pixel Weather nested mode as one coherent workspace.

Remaining human, physical-device, accessibility, platform and release gates
remain separate from implementation and CI completion. PR #56 remains open and
unmerged. `main` remains `8f141263aebb0f1571b0f8c90673138dd288fad3`.
No merge, live-site modification, hosting change or production deployment was
performed.


## 19. CURIOIDS and CHROMA LOOM 2.1 route integrations

Curioids is registered at `/curioid/apps/curioids/` with stable ID
`curioids` and its original standalone presentation role. The new route uses
the existing GameFrame host and packages the original HTML and first-party
resources byte-for-byte, with SRI and versioned cache hashes checked before
copy. It retains the full 100-creature roster, five-slot arena, 20-Pool
Builder, collection and website playground.

Curioids persistence remains under its existing same-origin owners:
- `curioids_save_v4` for the arena.
- `curioids_audio_v1` for sound preferences.
- `curioid-egg-collection-v1` for the separate website collection ledger.
- `curioids-egg-hunt-guide-seen-v1` for the guide preference.

The 2.1 route does not re-home or overwrite these records. The website ledger
is read and merged into the arena collection, while the parent collection
remains independent. The focused browser acceptance covers roster integrity,
the separate collection bridge, save/reload, validated import/export and
phone portrait/landscape behavior.

Chroma Loom is registered at `/curioid/apps/chroma-loom/` with stable ID
`chroma-loom`, Digital Art category and its original standalone role. Its
original page, flood engine and four shared first-party dependencies are
packaged byte-for-byte with reviewed SRI and cache hashes. The 2.1 wrapper
preserves the original same-origin frame approval by co-locating the game page
with its route. The game has no persistent user save to migrate. Chromium
acceptance covers the eight-colour flood, undo, hints, palette and weave
settings, glyphs, PNG export and phone portrait/landscape interaction.

Implementation and exact-head verification are separate. The original
Curioids/Chroma Loom test attempt exposed an overly literal embed-approval
assertion. The assertion was corrected to check the original URLSearchParams
contract, and the Room Remembers button selector was made exact. The combined
application source is included in `d89a02a0995aca1bdd7bbd9b541459f5ae8af2d2`.
CI is pending on that latest implementation head. Do not mark these routes
verified until the exact-head push and PR workflows pass.


## 20. HYPNOGRAFT 2.1 standalone studio

HYPNOGRAFT is registered at `/curioid/apps/hypnograft/` with stable ID
`hypnograft`, Creative Workspaces category and standalone presentation role.
The protected source is the complete 30-file `hypnograft/` tree. It is
packaged unchanged at `public/hypnograft/`, with its 29 SHA-256-pinned offline
assets and original HTML SRI entries checked before copy.

The 2.1 GameFrame wrapper retains the original same-origin workspace URL and
nested worker scope. The release-pinned worker still uses
`?release=v0.1.625`; its service worker and cache are not collapsed into the
root site's worker. Existing data owners remain unchanged:
- localStorage keys `dreamforge.archive.v1`, `dreamforge.studio.v1`,
  `dreamforger.career-suite.v1`, `dreamforge.shell-preferences.v1` and
  `dreamforge.storage-epoch`.
- current-generation keys `hypnograft.archive.v1`,
  `hypnograft.studio.v1`, `hypnograft.career-suite.v1`,
  `hypnograft.shell-preferences.v1` and `hypnograft.storage-epoch`.
- IndexedDB databases `dreamforger.workspace` and
  `hypnograft.workspace`.

The existing verified-copy migration keeps legacy sources for recovery. The
2.1 browser acceptance covers the main studio views, settings, original data
ownership, release-pinned worker activation, offline reload and phone layout.
Implementation is complete; exact-head CI remains pending.

## 21. Pocket Universe, The Last Corridor and Unreliable Lift 2.1

The three Games routes are now registered without rewriting their original
game engines:
- `/curioid/apps/pocket-universe/`
- `/curioid/apps/last-corridor/`
- `/curioid/apps/unreliable-lift/`

The shared adapter reuses the original 112 KB Games category bundle and
selects styles from the shared project stylesheet, avoiding the 2 MB shared
Projects Core. The original bundle is verified by its protected Git blob
identity and copied byte-for-byte. The legacy registration still validates
all ten Games category modules while the standalone package mounts only the
three selected apps.

Pocket Universe retains the monotonic best-time owner
`curioid-pocket-universe-best-v2` and Web Locks best-score commits. The Last
Corridor retains `curioid-last-corridor-progress-v2`, the lock
`curioid:last-corridor:v2`, its bounded validation, conflict protection,
recovery export and fail-closed malformed-data handling. Unreliable Lift is
session-only and retains its thirteen-floor passenger flow. The browser suite
covers launch, movement, progress persistence/reload, untouched corrupt data,
full passenger pickup/delivery and phone width. Exact-head CI is pending.

## 22. Digital Art five-app 2.1 batch

Five primary Digital Art entries now have stable 2.1 routes:
- `chromatic-fossils`: /curioid/apps/chromatic-fossils/
- `organic-errors`: /curioid/apps/organic-errors/
- `faultline-portrait`: /curioid/apps/faultline-portrait/
- `motion-residue`: /curioid/apps/motion-residue/
- `negative-space`: /curioid/apps/negative-space/

The package preserves the original 55 KB Digital Art category bundle and its
full nine-entry category registration contract. A compact adapter provides
the required canvas painter lifecycle, reduced-motion and visibility
suspension, original palette behavior and local PNG export. The filtered
stylesheet selects the shared component and app-specific rules rather than
shipping the full shared stylesheet. No persistent user-data stores are
introduced by these five modules.

Chromium acceptance covers mutation controls, organic pause/resume, pointer
drawing, negative-space inversion, valid PNG exports, responsive phone
wrappers and runtime/asset errors. Implementation is complete; exact-head CI
is pending.

## 23. Current route coverage and status

The canonical registry remains 56 primary experiences and 15 nested modes.
There are now 44 primary experiences with dedicated 2.1 routes and 12 that
remain compatibility-only or require parent-studio/feature-parity gates.
The latest implementation head recorded for this checkpoint is
`d89a02a0995aca1bdd7bbd9b541459f5ae8af2d2`. Both exact-head CI workflows
were in progress when recorded. Until they pass, all migrations in sections
20-22 are implemented but not marked verified.

The active Blueprint 2.4 and Roadmap 6.3 are referenced by this handover, but
their latest full Library copies were not discoverable in the Library
listing/search during this checkpoint. The available Library result was the
historical 10 December roadmap backup, not the active 6.3 edition. Do not
replace the missing originals with reconstructed documents. This checkpoint
and migration addendum provide the current verified repository handover
until the active Library files are restored.



## 24. Four parent creative studios migrated to CURIOID 2.1

Application source commit: `e9d1464834a6602df4ac80603f68bba42058652b`.

Four parent creative studios now have dedicated standalone 2.1 routes:

- Color Lab, stable ID `color-alchemist`: `/curioid/apps/color-alchemist/`
- Composition Studio, stable ID `layout-composer`: `/curioid/apps/layout-composer/`
- Image Lab, stable ID `texture-press`: `/curioid/apps/texture-press/`
- Vector Workshop, stable ID `vector-mark-studio`: `/curioid/apps/vector-mark-studio/`

The protected original `runtime/projects/categories/projects-category-creative-tools.js` bundle and shared project stylesheet remain the implementation source. The migration packages them behind a scoped 2.1 runtime rather than loading the full legacy Projects Core on each route. The runtime supplies the original workspace markup and binder contracts, colour engine, clipboard and export helpers, local speech and pronunciation services, canvas lifecycle, and mode mounting.

All fifteen canonical nested mode IDs remain unchanged across the four creative studios, Weather Studio and Sound Garden:

- Color Lab: Palette Extractor and Gradient Atlas.
- Composition Studio: Type Foundry and Poster Press.
- Image Lab: Strata Loom, Pattern Engine, Afterimage Studio, Pixel Sort Lab and Print Room.
- Weather Studio: Pixel Weather.
- Sound Garden: The Listening Room, Orbit Choir and Tide Signal.

The four studios preserve the original `curioid-workspace-mode-v1:<parent-id>` mode preference keys. Color Lab keeps `curioid-color-alchemist-palette-v1` and the existing ChromaForge/AURA archive keys. No replacement palette owner or automatic data migration was introduced.

Image Lab asset compatibility is intentionally read-only for legacy data. The 2.1 runtime discovers and reads existing `curioid-kernel-v1` artifact-index and blob records without opening the legacy database for writes or upgrades. New 2.1 imports and thumbnails are saved to the separate owner-scoped `curioid-creative-studios-v2` database. No legacy asset is moved, overwritten or deleted.

The 2.1 build now includes `build:creative-studios`. Static verification checks the four routes, stable parent and nested mode IDs, standalone roles, source/style pins, isolated image storage and packaged assets. The foundation workflow includes `check:creative-studios-browser`, which exercises all four routes, all fifteen modes, stored mode preferences, legacy image recovery, local import and thumbnail behavior, runtime errors and phone-width layouts.

The active catalogue remains 56 primary experiences and 15 nested modes. Dedicated 2.1 route coverage is now **48/56**, leaving **eight** primary experiences for the next migration pass. The canonical Digital Art catalogue, source reconciliation and app inventory README have been updated. Source reconciliation records implementation commit `e9d1464834a6602df4ac80603f68bba42058652b`; the app inventory and handover now describe the same route coverage.

Implementation status: committed to `rebuild/curioid-2.0-foundation` and included in PR #56. Exact-head push and pull-request workflows are pending. Do not mark this batch verified until both workflows pass on the implementation head. If either workflow reports a failure, fix only the concrete issue and record the new source head and both exact-head results.

Next priority after CI: reconcile the remaining eight missing route IDs against the canonical catalogue, existing source modules and route-compatibility policy. Select the next migration by user value and preservation risk. Do not redo Sound Garden or Weather Studio, which already have dedicated 2.1 parent routes.

The active Blueprint 2.4 and Roadmap 6.3 Library copies were not discoverable in the accessible Library listing or semantic search. The 10 December roadmap backup remains historical and is not substituted. No reconstructed Blueprint or Roadmap has been created. This repository handover is the active implementation record until the current Library documents are restored and synchronized.

PR #56 remains open and unmerged. `main` remains `8f141263aebb0f1571b0f8c90673138dd288fad3`. No merge, live-site modification, hosting change or production deployment has been performed.


### Canonical seven-route ownership audit

The 14 December catalogue now has 49 entries with standalone `v2Path` declarations out of 56 primary experiences. Seven entries remain without standalone paths:

1. `duo`: the full 75-game collection still uses its established route. DUO Side Room is a Field Notes-linked story route, not the main collection.
2. `food-alchemy` (Food Foundry): an existing 2.1 preview page is at `apps/food-foundry/`. Reconcile preview readiness and attach it to the canonical catalogue only when the feature state is appropriate.
3. `throat-lab`: the legacy THROAT route and Echonoise/Lexicon handoff remain; resolve whether the 2.1 entry should be a standalone view or a hosted audio mode.
4. `aether-os`: decide its standalone or hosted placement against the decomposed Sandbox/creative-workspace architecture.
5. `espen-pro`: an existing 2.1 page is at `apps/espen-pro/`, while the catalogue still points to `espen-pro.html`. Preserve the top-level browsing context required for screen and camera capture.
6. `devtoys` (GLITCHYARD): the established Applications and Tools document route remains; resolve standalone versus Sandbox placement.
7. `sandbox-os`: intentionally hosted within Doors98. Preserve its explicit host mapping; do not create an additional operating-system shell.

Food Foundry and Espen Pro are the first route-ownership candidates because their 2.1 page files already exist. Verify feature readiness, user-data continuity and browser permissions before registering them as dedicated 2.1 routes. The count of 49 is based on the canonical standalone `v2Path` declarations, not the number of page files in the route tree.

Browser acceptance setup was corrected in commit `92805d83bb306920c31fbf5c6b318e85ffce7596` to open Image Lab's intentionally collapsed asset shelf before exercising asset inspection, thumbnail creation and import. The application source commit remains `e9d1464834a6602df4ac80603f68bba42058652b`.


## 25. 14 December 2026 session checkpoint: Unreliable Lift acceptance correction

**Implementation source commit:** `275293054ca494566d9ef57bf75314a51e58f77f`  
**Branch:** `rebuild/curioid-2.0-foundation`  
**PR:** [#56](https://github.com/stelioswinters/curioid/pull/56), open and unmerged.

The preceding exact-head CI run on `31dc5fbba9fb36c611c52765b1a9832ca9bef69a` failed in the combined Tiny Games browser acceptance at `v2/scripts/verify-tiny-games-browser.mjs:110`. The Unreliable Lift implementation correctly reports `PASSENGER ON BOARD` after the pickup-floor arrival, but the test incorrectly waited for `READY`. The test now waits for the actual passenger-on-board state before checking the destination and delivery flow. No gameplay code, stable IDs, storage keys or visitor data were changed.

The correction is committed as `275293054ca494566d9ef57bf75314a51e58f77f`. Exact-head workflows are running on this source commit:

- Push workflow [49234767022](https://github.com/stelioswinters/curioid/actions/runs/49234767022): in progress at checkpoint time.
- Pull-request workflow [49234775582](https://github.com/stelioswinters/curioid/actions/runs/49234775582): in progress at checkpoint time.
- Previous failure evidence: PR workflow [49233390144](https://github.com/stelioswinters/curioid/actions/runs/49233390144), step 63, Pocket Universe / The Last Corridor / Unreliable Lift browser acceptance. The timeout was the incorrect pickup-state assertion described above.

**Implemented:** acceptance assertion corrected and committed.  
**Verified:** not yet. Both new exact-head workflows must finish successfully before this batch is marked CI-verified.  
**Not claimed:** human playtesting, physical-device review, final release readiness, merge or production deployment.

**Next priority:** finish the exact-head push and PR workflows on the corrected source. Fix only any concrete remaining failure. Then continue the canonical seven-route ownership audit: DUO, Food Foundry, THROAT, Aether, Espen Pro, GLITCHYARD and the intentionally Doors98-hosted Sandbox. Preserve the existing reasons for withholding route ownership until feature parity, data continuity and browser permission requirements are satisfied. Do not create a duplicate Sandbox desktop.

PR #56 remains open and unmerged. `main` remains `8f141263aebb0f1571b0f8c90673138dd288fad3`. No merge, production deployment, hosting change or visitor-data operation has been performed.

## 26. GLITCHYARD 2.1 standalone migration checkpoint: 14 December 2026

**Stable experience ID:** `devtoys`
**Dedicated route:** `/curioid/apps/glitchyard/`
**Original compatibility route:** `applications-tools-apps.html#devtoys`
**Source:** `apps/creative/glitchyard-app.js` (preserved byte-for-byte in the 2.1 packaged asset)

GLITCHYARD is now registered as a standalone 2.1 experience. Its 39 original tools remain intact. The new route packages the protected source into `public/generated/glitchyard-app.js`, loads it only on the dedicated page and disposes its browser resources when the page is left. The complete legacy GLITCHYARD stylesheet is retained and tuned for the standalone page, phone navigation and reduced motion.

The workbench remains local-only. It introduces no account, remote API, third-party CDN, input upload or persistent input store. Its original legacy document and stable fragment remain available. No existing data owner or storage key is changed.

Build and acceptance coverage added:
- `v2/scripts/build-glitchyard.mjs` packages the original source without modifying it and checks all 39 unique tool IDs.
- `v2/scripts/verify-glitchyard.mjs` checks stable catalogue identity, original route retention, local-only behavior, route count and package wiring.
- `v2/scripts/verify-glitchyard-browser.mjs` checks all 39 tools, search, UUID generation, JSON formatting, no external requests, phone layout and reduced motion.
- The package build and development commands now generate the GLITCHYARD asset; the foundation workflow runs the dedicated browser acceptance.

Route coverage is now **51/56** primary experiences, with five remaining: DUO, Food Foundry, Aether, Espen Pro and the intentionally Doors98-hosted Sandbox. Do not create a second Sandbox desktop. Keep Food Foundry and Espen Pro out of canonical `v2Path` ownership until their existing feature, data, capture and browser-permission gates are accepted.

**Implementation source head:** populated when this checkpoint is committed.
**Exact-head CI:** pending. The prior 14 December exact-head workflow runs are superseded by this source change. Require fresh push and PR workflows on the new commit before calling this batch verified.
**Next implementation priority after CI:** continue Aether's source/ownership migration, then resolve DUO's full 75-game parity and the Food Foundry / Espen Pro acceptance gates. Keep human testing, physical-device review, final release assembly and production authorization as distinct gates.

PR #56 remains open and unmerged. `main` and the live site are unchanged. No deployment, hosting, DNS, visitor-data or production operations were performed.

## 27. THROAT 2.1 standalone route checkpoint: 14 December 2026

**Stable experience ID:** `throat-lab`
**2.1 route:** `/curioid/apps/throat-lab/`
**Legacy route retained:** `/curioid/throat-lab.html`
**Phrase handoff:** Echonoise 2.1 opens the new route with the encoded `phrase` query parameter.

The 2.1 page reuses the original THROAT controller, worklet, MP3 worker and pronunciation module. The base URL is set to `/curioid/` before the controller starts, so relative worklet, worker, dictionary script and dataset paths resolve against the existing canonical assets. The Echonoise pronunciation dictionary and saved overrides remain one shared owner. THROAT reads the saved overrides and does not write or clear them.

The original route remains in place for older links and the legacy Echonoise runtime. The existing browser acceptance covers AudioWorklet failure cleanup and retry, shared pronunciation override, local synthetic recording and WAV export. The new 2.1 route acceptance additionally covers phrase loading, shared lexicon fetch, read-only storage and mobile overflow.

Route coverage is now **51/56** primary experiences. Five ownership or acceptance decisions remain: DUO full 75-game parity, Food Foundry balance/data parity, Aether architecture and workspace migration, Espen Pro editor/capture parity, and Sandbox hosting inside Doors98.

**Exact-head CI:** pending. The GLITCHYARD and THROAT changes must be accepted only after the static build and both route browser checks pass on the same candidate commit.
PR #56 remains open and unmerged. `main` and the live site are unchanged. No deployment, hosting, DNS or visitor-data operations were performed.

## 28. Food Foundry 2.1 preview route checkpoint: 14 December 2026

**Stable experience ID:** `food-alchemy`
**2.1 route:** `/curioid/apps/food-foundry/`
**Legacy route retained:** `/curioid/original.html#curioid=food-alchemy`
**Status:** registered private feature preview; human balance/enjoyment acceptance remains open.

The existing 2.1 Food Foundry page is now reachable from the canonical Games catalogue without changing its stable identity. It remains visibly labelled as a private feature preview and keeps the established edition link available. The 2.1 build includes the 141-ingredient Discovery Lab, 259 authored recipe pairs, the six-service Expedition, Cookbook, Kitchen Market, Journal, Shopping List, timer, Trashcan, personal settings and portable recovery import/export.

Migration preserves the exact legacy localStorage source values as read-only data. Cookbook, Expedition, preferences and the restore journal remain separated within the `food-alchemy/workspace` owner namespace. The source and Chromium acceptance cover legacy-source preservation, desktop preference import, discovery, authored recipes and search, trash recovery, Expedition rewards, portable backup validation, interrupted-restore recovery and phone layout.

The earlier route-ownership hold is superseded by this checkpoint. The preview is registered and can be evaluated through the 2.1 catalogue, but this is not final product acceptance. Human balance and enjoyment playtesting remains the outstanding Food Foundry gate.

Route coverage is now **52/56** primary experiences. Four route ownership or parity decisions remain: DUO full 75-game parity, Aether architecture and workspace/attachment migration, Espen Pro editor and top-level capture parity, and Sandbox hosting inside Doors98.

**Exact-head CI:** pending on the updated 14 December source head. Require both push and PR workflows, including Food Foundry and the full app regression suite, before marking this checkpoint CI-verified.
PR #56 remains open and unmerged. `main` and the live site are unchanged. No deployment, hosting, DNS or visitor-data operations were performed.


## 29. Aether recovery and DUO profile sub-schema checkpoint  -  14 December 2026

**Implementation source head:** `682edae2312b668b8b660d5cb0bf0c04b33d4332`  
**Branch:** `rebuild/curioid-2.0-foundation`  
**PR:** #56, open and unmerged.

Aether's 2.1 route now has a safe legacy workspace-copy path: when IndexedDB is healthy but empty, the verified legacy localStorage workspace array is copied atomically with `add()`, checked by exact read-back, and left unchanged in its original key. A transaction-scope defect in the migration helper was corrected. File nodes imported without embedded bytes now expose a user-controlled reconnect action. Reconnection writes new bytes to the existing node, preserves its ID and edges, verifies the workspace save, and removes the newly-created asset if the operation fails. Browser acceptance covers legacy source preservation, no duplicate migration on reload, detached-file reconnect, stable node ID, isolated prior imports and reconnect persistence.

DUO's existing single-profile ownership contract is unchanged. The synthetic legacy profile in `v2/scripts/verify-duo-browser.mjs` now covers the `memory-crew` alias, merged per-game statistics, history, saved-match snapshot, best-of series, Arcade Night and daily-challenge state. Read-back assertions cover the current key and retain the original legacy profile bytes. Metadata-only match history is preserved as non-replayable rather than being turned into invented actions. The fixture does not replace per-game action/snapshot validation or physical two-device network testing.

The browser test assertion for Aether's legacy fixture was aligned with the actual seeded content. The next run includes this correction and the expanded DUO fixture.

**Exact-head workflows for source head 682edae2312b668b8b660d5cb0bf0c04b33d4332:**
- Push: 49330983352  -  running at checkpoint time.
- Pull request: 49331004243  -  running at checkpoint time.
- Do not claim CI acceptance until both complete successfully on the same current source head.

**Next priority:** inspect both exact-head workflow results and fix only concrete failures; then continue DUO per-game snapshot compatibility and the remaining physical two-device reconnect gate. Preserve the open distinction between implemented, automated-test verified, human accepted, physical-device accepted and released.

No merge, production deployment, hosting/DNS change or visitor-data migration was performed.


## 30. Creative Studios workspace tab runtime fix  -  14 December 2026

**Implementation source commit:** `50ee17bfba855ebe19dc84bb7815fd5de732e653`  
**Branch:** `rebuild/curioid-2.0-foundation`  
**PR:** #56, open and unmerged.

The exact-head Creative Studios browser check exposed a runtime error on the
Color Lab route: `tabs.forEach is not a function`. The workspace binder used
the single-element `$` query helper for a collection that it iterates, finds
and filters. It now uses the existing array-returning `$$` helper. The static
Creative Studios verifier pins this collection contract so the mismatch is
caught before browser acceptance. Existing workspace selection, keyboard
navigation, persistence, original assets, IDs and data ownership are retained.

Both predecessor workflows on `e76a2cf1247ac84e269cc1c5d2185992c956db55`
failed at step 67 with this same real runtime defect:
- Push #49334588705.
- Pull request #49334607453.

The DUO Chromium gate in the PR run passed all 78 games and the existing rules
and initial snapshot round-trip audit, alongside synthetic legacy profile
migration and read-back, alias/stat merges, history, saved match, best-of,
Arcade Night, daily challenge, old-route storage continuity, invitation URL
and phone layout. Complete per-game legacy save/snapshot mapping and physical
two-device adverse-network acceptance remain open.

**Exact-head verification for implementation commit 50ee17bfba855ebe19dc84bb7815fd5de732e653:**
- Push #49336101304: in progress when documented.
- Pull-request run: not yet returned for this new head when documented.
- Do not mark the fix verified until both required workflows pass on the same
  latest source commit. Any docs-only follow-up commit also supersedes this
  exact-head evidence and requires a fresh check.

**Next priority:** complete exact-head CI on the latest branch tip, fix any
specific failure, then resume DUO per-game snapshot compatibility and the
remaining acceptance/data/security/release gates. No merge, production
release, hosting change or visitor-data operation has been performed.


## 31. Creative Studios regression-guard correction  -  14 December 2026

**Correction:** the code defect was fixed by commit
`5e8491d4a2ccf600a0e0798462ea16a75b204f74`, which changes the workspace tabs
collection from the single-element query helper to the array-returning helper.
The preceding `50ee17b` commit only introduced the static regression guard;
its attempted source replacement was a no-op because JavaScript string
replacement interprets `$$` specially. This corrects the attribution in
section 30 without hiding that mistake.

Push workflow #49336766244 and PR workflow #49336787396 on 5e8491d both failed
at step 16, the static build gate. The assertion in
`v2/scripts/verify-creative-studios.mjs` accidentally expected the old
single-node selector, so the guard itself - not the corrected runtime - failed.
The guard is now expressed as a regex requiring the array helper call. The
runtime source was re-read and confirmed to contain the corrected `$$` call.

The next source commit supersedes those failed workflow results. Require fresh
push and PR runs on the same latest branch tip, including browser step 67, to
pass before declaring the Creative Studios correction accepted.

DUO's 78-game browser audit passed on the earlier pre-Creative-Studio-fix run;
that does not close per-game legacy snapshot compatibility or the physical
two-device network gate. Next development task after CI is to preserve a
saved DUO match when restoration fails, then verify round-trips after game
actions rather than only at the initial position.


## 32. Creative Studios shared palette dependency  -  14 December 2026

**Failure evidence:** push #49337667658 and PR #49337690298 both passed the
static build and first 66 acceptance checks, then failed at browser step 67
when Composition Studio's Poster Press mode threw `palettes is not defined`.
This is separate from the already-fixed workspace tab selector error.

The protected original category bundle refers to the `palettes` table provided
by `projects-core.js`. The isolated 2.1 package registers and loads this same
category bundle without the legacy core, and the standalone runtime had not
published the shared palette dependency. The fix copies the canonical 16-key
palette registry from `runtime/projects/projects-core.js` into the standalone
runtime and exposes it on `window` before `legacy-category.js` is loaded.
Static verification also checks every palette key, global export and the
packaged Poster Press reference. Original category source/style bytes and
their protected hashes remain untouched.

Fresh push and pull-request workflows are required for the new source head.
The 78-game DUO and other earlier browser tests passed in both prior runs, but
Creative Studios acceptance and final exact-head CI remain pending until the
next runs finish. Next development priority: retain DUO saved-match data when
a structurally valid but game-invalid snapshot fails restoration; then add
mid-game snapshot validation.

No merge, deployment, DNS/hosting change or visitor-data operation occurred.


## 33. Image Lab nested modules missing from standalone package  -  14 December 2026

Failure evidence: push #49339508666 and PR #49339531339 both passed the first
66 checks on commit 1ed56bf, including source/build and the all-78-game DUO
browser test, then failed at Creative Studios step 67. The missing mode was
strata-loom; its stage reported workspace mode strata-loom is not available
in this package.

The nested tool implementations already exist in preserved source bundles:
strata-loom and afterimage-studio are registered by
runtime/projects/categories/projects-category-digital-art.js, while
pattern-engine is registered by
runtime/projects/categories/projects-category-web-experiments.js. The
isolated Creative Studios build previously shipped only the creative-tools
category bundle. The package now includes both auxiliary original category
bundles, checks their pinned Git blob hashes, loads them after the standalone
runtime and before the creative-tools bundle, and selectively registers only
those three Image Lab child modes. The CSS extraction scans the bundled
source categories too, preserving the original styles for these tools.

All original category sources and storage/data ownership remain unchanged.
The next exact-head push and pull-request workflows must pass the full
Creative Studios browser matrix (all fifteen modes, legacy image asset
inspection/thumbnail, local import and desktop/phone layouts).

Next code priority after CI: preserve DUO saved-match records after a rejected
game-specific snapshot, then add mid-game snapshot round-trip coverage.
Human and physical-device tests, separate-device network adversity, security,
rollback and production release authorization remain open. No merge or deploy.


## 34. Auxiliary category script order correction  -  14 December 2026

Review of commit 31d6f4f caught a builder placement mistake: the added
Digital Art and Web Experiments script tags were inserted into the startup
wrapper source string rather than the generated index HTML. Corrected the
builder so the generated page loads standalone runtime first, then the two
auxiliary category bundles, followed by vocal lexicon, creative-tools and
the studio launcher. This is a source review correction, not a passed CI
claim; fresh exact-head push and PR workflows must verify the generated page.


## 35. Image Lab local image decoder restored; exact-head CI passed  -  14 December 2026

**Application source head:** `4a524738d26a1d11344ca2e5c220a5307169e7b6`  
**Branch:** `rebuild/curioid-2.0-foundation`  
**PR:** [#56](https://github.com/stelioswinters/curioid/pull/56), open and unmerged.

**Failure fixed:** on the preceding source head, both exact-head workflows failed at Creative Studios browser step 67 because Image Lab's preserved import binder called `decodeLocalImage`, which was not present in the isolated 2.1 runtime. The protected Projects Core already supplied this shared image pipeline to the legacy category script; the standalone package omitted it.

The runtime now carries the original local image helper pipeline and exposes its eight functions before the protected Digital Art category executes. This includes JPEG EXIF orientation parsing, GIF/APNG/WebP metadata, bounded header inspection, ImageBitmap orientation normalization, import-note formatting and local downsampling. The existing 32 MiB input and 32-megapixel decoded-pixel limits are retained. The static verifier now protects helper presence, exports, limits and EXIF behavior. No protected category source, shared style, route ID, storage owner, legacy file, or user data was changed.

**Exact-head CI: VERIFIED**
- Push [#49348394442](https://github.com/stelioswinters/curioid/actions/runs/49348394442): success, 76/76 steps on the exact application source head above.
- Pull request [#49348407440](https://github.com/stelioswinters/curioid/actions/runs/49348407440): success, 76/76 steps on the same head.
- Creative Studios (step 67), GLITCHYARD (68), Espen Pro editor/persistence (69), four-viewport capture (70), combined release artifact (71) and responsive comparison artifact (72) all passed.
- The combined static release and visual-comparison artifacts were uploaded successfully for this head.

This closes the Image Lab local-import CI blocker only. It does not certify human usability, physical devices, full legacy feature parity or production readiness.

**Next priority:** preserve a DUO saved match when a game-specific snapshot cannot be restored; add post-action snapshot round-trip checks. Then continue the remaining physical-device, human, accessibility, security, rollback, owner-authorized hosting and production-release gates.

PR #56 remains open/unmerged; `main` and the live site are unchanged. No production, hosting, DNS, Cloudflare, cache or visitor-data operation was performed.


## 36. DUO rejected-resume data preservation  -  exact-head CI passed, 14 December 2026

**Application source head:** `f8d954b99410a1031e338b245dde579bc11a48a9`  
**Branch:** `rebuild/curioid-2.0-foundation`  
**PR:** [#56](https://github.com/stelioswinters/curioid/pull/56), open and unmerged.

**Defect fixed:** the DUO 2.1 generated route deleted a structurally valid saved match after a game-specific snapshot restore failed. The new generated-route handler disposes the partial game instance, returns to the lobby before any failed state can be saved over the visitor's record, restores and persists the original saved-match object, re-enables Resume, and reports that the save is preserved.

The change is applied during 2.1 HTML generation; the protected original `duo.html` Git blob remains unchanged. The static verifier requires the original fallback source to remain byte-identical and verifies the new 2.1-only preservation handler. Chromium acceptance uses the migrated Chess fixture whose top-level saved-match structure is valid while its game snapshot is invalid. The test verifies exact savedMatch read-back, Resume availability, no active game after failure, visible lobby/hidden stage and unchanged legacy `duo-ultra-v2` source bytes.

**Exact-head CI: VERIFIED**
- Push [#49350727594](https://github.com/stelioswinters/curioid/actions/runs/49350727594): success, 76/76 steps on the exact source head above.
- Pull request [#49350743605](https://github.com/stelioswinters/curioid/actions/runs/49350743605): success, 76/76 steps on the same head.
- The complete 78-game DUO browser acceptance passed, including the rejected game-specific resume test.
- The full site browser matrix, Creative Studios/Image Lab, Espen Pro, responsive screenshots and both release artifact uploads passed.
- Exact combined release and visual comparison artifacts were uploaded for this source head.

This closes the generated 2.1 route's rejected-resume data-loss defect only. The original compatibility route remains untouched. This does not claim two-physical-device network acceptance, human playtesting, production approval, merge or deployment.

**Next priority:** add post-action snapshot round-trip checks to the all-78-game audit, for action-producing games that expose the snapshot contract. Continue separate human/device, accessibility, network adversity, security, rollback, owner-authorized hosting and production-release gates.

PR #56 remains open/unmerged; `main` and the live site are unchanged. No production, hosting, DNS, Cloudflare, cache or visitor-data operation was performed.

## 36. DUO failed-resume preservation and post-action snapshot recovery  -  14 December 2026

**Latest implementation/test commit:** `d9db58c1b3a15bb1e13fd940bbc51fb7f60623b6`  
**Latest tracking-document commit:** `53cc0572678ea6fb5828f8c4bd3f4671422da839`  
**Branch:** `rebuild/curioid-2.0-foundation`; **PR #56:** open and unmerged.

The current DUO 2.1 builder transforms only the generated standalone route's failed-resume handler: a structurally valid but game-invalid snapshot no longer deletes the saved match. It destroys the failed game instance, returns to the lobby, persists the original saved-match record and leaves the protected `duo.html` source and old route behavior unchanged. The source verifier checks the exact protected legacy handler and the transformed route behavior. The browser test already verifies the rejected-resume recovery and preservation of the original `duo-ultra-v2` bytes.

This batch adds a separate synthetic Chromium persistence fixture to `v2/scripts/verify-duo-browser.mjs`:

1. Starts a same-screen Nim game, applies one legal move and reads back the owner-scoped saved-match record. The saved position must represent the move, not the initial board.
2. Restores that exact valid mid-match snapshot and verifies round-trip equality.
3. Submits a deliberately inconsistent snapshot (remaining piles do not reconcile with tokens already taken). The validator must reject it and leave the live position unchanged.
4. Reloads the page, checks that the snapshot and action metadata survived, resumes the match and checks the exact board/state again.
5. Checks that the legacy profile source bytes remain unchanged across the entire test.

All fixtures use synthetic local profile data; no real visitor data, imported files, production site or hosting configuration is accessed or modified. Existing 78-game migration, rules, browser and responsive assertions remain in the same suite.

**Verification status:** code and test are committed, but exact-head CI is pending for the final branch tip after the tracking-document updates. The previous green runs on `f8d954b` do not cover the new regression and must not be reused as approval. Require both the push and PR workflows on the same latest PR head; inspect logs and fix concrete failures without weakening checks.

**Next priority after CI:** continue DUO per-game legacy save/snapshot schema coverage and action-state round trips; retain the physical two-device invite/game/reconnect test as a separate acceptance gate. Then continue the remaining app parity, safe data-migration inventory, human/physical-device/accessibility, security, populated backup/restore, rollback, source-baseline reconciliation and explicitly authorized production-release gates.

PR #56 remains open/unmerged. Do not merge or deploy. `main`, production hosting, DNS/Cloudflare configuration, caches and visitor-owned data remain unchanged.


## 37. DUO post-action snapshot audit and expanded legacy storage preflight  -  14 December 2026

**Implementation checkpoint:** `4fae7500d7f9e3bf2fd0040b31109ab99e38edf4`  
**Branch:** `rebuild/curioid-2.0-foundation`  
**PR #56:** open and unmerged.

### DUO

The generated 2.1 route's 78-game seeded audit now performs eight interactions.
For every game that exposes an initial snapshot and accepts actions, the audit
clones the post-action snapshot, reapplies it to the active instance and
compares the subsequent snapshot exactly. It records
`postActionSnapshotEligible` and
`postActionSnapshotRoundTrips`; at least one eligible game must be exercised
and every eligible game must pass. The original source document and the
source-pinned game modules are not edited.

The synthetic local Nim persistence test now waits for the exact saved-match
record to become durable before checking it. It verifies the move was accepted,
the same game and mode remain active, the action count increments, the match
remains non-terminal, the live snapshot reflects the move, and the owner
profile contains the same post-move snapshot. Its valid/invalid restore,
reload/resume and old-key preservation checks remain.

An initial exact-head check caught one verifier mismatch: the builder inserted
the post-action audit into generated HTML but the independent expected-HTML
contract did not yet model that transformation. The verifier now independently
applies the same explicit transformation and checks the corresponding summary
fields. This corrects the contract rather than weakening it.

### Legacy storage inventory

A source-focused review found additional legacy keys and families omitted from
the first read-only allowlist. The reader now explicitly includes the exact
keys for Sandbox assistant persona, shared motion/frame-rate/display/audio
preferences, Curioids save/unlock/guide state and important-notes acknowledgement.

It also accepts four source-verified dynamic families only when a caller
supplies a complete bounded key: per-experience project preferences,
assistant presentation mode, automatic assistant voice and Exchange's
per-experience/per-folder seen timestamp. Anchored slug patterns reject
traversal-like or malformed IDs. No localStorage enumeration, prefix scan,
write or delete operation is exposed. Source-backed tests load the protected
owner modules and assert the names really exist.

The following remain explicitly excluded: Doors98 trusted publisher keys
(code-execution trust must be re-authorized); Exchange's cross-tab sync marker
(transient coordination); worker recovery markers in sessionStorage; and
DUO invitation/TURN session data. Aether's `aether-assets-v1` OPFS directory,
IndexedDB references, filename format and source size/count bounds are now
recorded in the migration inventory. Binary migration and app-specific
transform/read-back are still incomplete.

### Exact-head CI

The first CI attempt after the new code exposed two verification mismatches,
both corrected without removing coverage:
- DUO expected-generated-HTML parity was missing the builder's audit rewrite.
- The Curioids guide key in the new inventory had a singular spelling; the
  protected source uses `curioids-egg-hunt-guide-seen-v1` (plural).

The following exact-head runs were pending when this checkpoint was prepared:
- Push workflow [#49355562104](https://github.com/stelioswinters/curioid/actions/runs/49355562104).
- PR workflow [#49355569190](https://github.com/stelioswinters/curioid/actions/runs/49355569190).

Re-check both workflows against the final documentation-synchronized PR head.
Do not reuse earlier green runs or claim this batch verified before both
complete successfully. No check was weakened to mask the initial failures.

**Next work:** inspect and complete game-specific DUO save/resume compatibility
beyond the Nim synthetic fixture; continue app-by-app storage migration,
especially dynamic database and full OPFS/Blob references; then complete
external two-device, human, accessibility, security, rollback and separately
authorized release gates.

PR #56 remains open/unmerged. The protected root DUO source, `main`,
production hosting, DNS/Cloudflare configuration, caches and visitor-owned
storage remain unchanged. No real visitor data was read or modified.


## 38. DUO randomized-opening saved-match recovery  -  14 December 2026

**Source commit:** `c4b256ca1af16e68cdd8d08b8ad43befc417984a`  
**Branch:** `rebuild/curioid-2.0-foundation`; **PR #56:** open and unmerged.

The expanded browser test first exposed a test-harness property-path mistake: it queried the resumed snapshot at the top level, though the diagnostic result stored it at `resumed.instance.snapshot`. The corrected assertions verify the active instance's snapshot getter, exact snapshot, action count, and unchanged legacy profile bytes.

The test fixtures then led to a source-level compatibility fix in the 2.1 builder: Tic-Tac-Toe and Connect Four had snapshot validators that hard-coded Player 1 as the opener despite DUO's randomized first player. The generated 2.1 route now checks move-count parity against the seed-derived `api.firstPlayer`, including terminal and non-terminal turn expectations. Existing snapshot envelope shapes are unchanged. The original `duo.html` and the 14 source-pinned game modules remain protected and unchanged.

Exact-head CI passed on this commit:
- Push run [#49365986030](https://github.com/stelioswinters/curioid/actions/runs/49365986030): 76/76 steps, success.
- PR run [#49365994677](https://github.com/stelioswinters/curioid/actions/runs/49365994677): 76/76 steps, success.
- Both included the 78-game DUO Chromium suite, legacy profile migration checks, four game-specific save/reload/resume schemas in addition to Nim, app browser/storage checks, build/assembly, visual capture and artifact uploads.

The successful push run emitted the combined static release candidate and visual-comparison artifacts. They are workflow artifacts only and do not mean the site has been deployed.

Next code batch: extend the seeded all-game audit to assert exact durable saved-match serialization and `cleanImportedSavedMatch` round-trip for every eligible non-terminal undoable game. This is prepared but not on the branch yet. Real two-device acceptance, complete per-app migration/read-back, human/device/accessibility/security/rollback and production release remain open.

Do not merge or deploy. `main`, production hosting, visitor data, DNS and Cloudflare settings remain untouched.


## 39. CURIOID 2.1 standalone-game quality and catalogue reconciliation  -  14 December 2026

**Branch:** `rebuild/curioid-2.0-foundation`  
**PR:** #56, open and unmerged  
**Source checkpoint before this documentation commit:** `61bf452d104ce4b6b8d9b21e2750a81edd27e600`

### Current inventory

- 57 active primary experiences, 15 nested workspace modes and six canonical categories.
- Games category contains 20 entries.
- 56 primary experiences have dedicated 2.1 routes. Sandbox is intentionally hosted inside Doors98.
- Nine uploaded standalone games have stable catalogue IDs. Stillwater is non-featured and preserves `stillwater_archive_v1`.

### Game-quality changes in this batch

- Liminal Vault auction windows and rival/anomaly cadence softened.
- Resonance pitch/blend/phase tolerance and lock threshold tuned.
- Until 05:59 signal ping cost and regeneration tuned.
- Quiet Wing now records real stability grades and permits a fully placed, conflict-free layout to seal from 70% stability upward.
- Tethered Void double-jump unlock advanced and three-depth checkpoints added, with bounded echo loss on re-entry.
- Threshold mistakes now cost Coherence while retrying the current level and retaining its range; a depleted run restarts at Level 1.
- Pale Canopy prestige growth multiplier reduced from 1.48 to 1.40.
- Stillwater integrated as a standalone GameFrame game, with preserved score owner, longer opening run, improved pulse tolerance/charge/time rewards, simplified control hierarchy and lifecycle/reduced-motion support.

### Regression coverage and findings

- Registry/presentation contracts now expect 57 unique primary experiences, 20 Games entries and 56 dedicated routes.
- Static imported-game contracts cover six first-wave HTML games and their original save keys, standalone routes and lifecycle support.
- Desktop/phone Chromium acceptance covers all six game imports, graded Quiet Wing arrangements, near-target Resonance tuning and Stillwater pulse/pause controls.
- The Room Remembers browser sequence observer now counts only transitions into illuminated tiles, avoiding the earlier add/remove mutation double-count.
- The GLITCHYARD static contract was updated to 57 primary experiences and 56 standalone routes after a subsequent exact-head run exposed its stale 56/55 assumption.

### Verification status at this checkpoint

The six-game dev browser matrix and the individual Stillwater desktop/phone acceptance passed on the current code candidate before this documentation update. A previous candidate failed the standalone Stillwater desktop pulse test; the pointer test was changed to dispatch a bubbling PointerEvent and assert the game is active before checking wave emission. A subsequent exact-head workflow then exposed the stale GLITCHYARD 56/55 static count, which is corrected in this source batch.

Fresh exact-head push and pull-request workflows must pass after this commit before this batch is called CI-verified. Read the live PR head and Actions results rather than relying on older source-head runs. Do not mark the project 100% complete while the human/device, full legacy-data migration, security, rollback and deployment gates remain open.

PR #56 remains open/unmerged. Do not merge or deploy this candidate. Production hosting and visitor data remain untouched.


## 40. Homepage Expert catalogue count aligned to the ninth uploaded game  -  14 December 2026

The final catalogue review found five stale browser assertions in
`verify-homepage-browser.mjs`: four Expert-mode total-card checks still
expected 56 visible experiences and the Games filter expected 19. They now
assert the current 57 primary experience total and 20 Games entries. This
preserves the full interaction coverage (Expert reveal, category clear,
filtered Games view and cross-category navigation); no test path was removed.

The latest full exact-head push and pull-request workflows must include this
test change before CI can be considered green. The live PR head is the source
of truth for their status.


## 42. CURIOID 2.1 standalone-game refinement and complete exact-head CI  -  14 December 2026

**Verified source head:** `955f14a8b8c4b8ab6954a99c1c0ef3de4a2533c0`  
**Branch:** `rebuild/curioid-2.0-foundation`  
**PR:** #56, open and unmerged

### Inventory and implementation

- 57 active primary experiences, 20 Games entries, 15 nested workspace modes and 56 dedicated routes. Sandbox remains intentionally hosted inside Doors98.
- Nine uploaded standalone Games are catalogued with stable IDs: Liminal Vault, Resonance, Until 05:59, Quiet Wing, Tethered Void, Threshold, Pale Canopy, STRATUM V and Stillwater.
- Game difficulty/recovery refinements: slower Liminal Vault auction/rival cadence; more forgiving Resonance calibration; lower Until 05:59 ping cost and steadier signal recovery; graded Quiet Wing sealing; earlier Tethered Void double-jump and three-depth checkpoints; same-level Threshold retries after one mistake; smoother Pale Canopy prestige growth.
- Stillwater is integrated as a standalone GameFrame route with its original `stillwater_archive_v1` score owner preserved, a longer opening run, improved pulse tolerance/charge/time rewards, simplified controls and reduced-motion/background lifecycle support.
- Added/updated the game, catalogue, route and browser acceptance contracts; corrected the Room Remembers observer to count transitions into lit tiles; aligned GLITCHYARD, homepage and visual-capture catalogue assertions with 57/20 totals.

### Exact-head verification

Both required GitHub Actions workflows tested the same source head and passed every step:

- Push [49380901414](https://github.com/stelioswinters/curioid/actions/runs/49380901414): **success, 76/76 steps**.
- Pull request [49380914593](https://github.com/stelioswinters/curioid/actions/runs/49380914593): **success, 76/76 steps**.

The suite included static source/registry contracts; build/type-check and combined release assembly; all six first-wave imported-game desktop/phone checks; Stillwater browser controls; homepage Basic/Expert and four-viewport source/preview capture; DUO 78-game actions, snapshot and saved-match round-trips; online-session synthetic reconnect; IndexedDB/OPFS/browser-restart recovery; and app-specific Chromium checks for the migrated experiences.

Temporary GitHub Actions artifacts from the push run:
- [Combined static release candidate](https://github.com/stelioswinters/curioid/actions/runs/49380901414/artifacts/16803743081), 7,825,621 bytes.
- [Four-viewport visual comparison](https://github.com/stelioswinters/curioid/actions/runs/49380901414/artifacts/16803947473), 4,642,321 bytes.

These are CI artifacts, not deployed production output and not yet the final signed production ZIP/checksum.

### Remaining release gates

Automated source/build/browser acceptance is green for this source head, but CURIOID 2.1 is not 100% complete. Still open: the full app-by-app legacy localStorage/IndexedDB/OPFS/Blob/file-handle migration map and versioned read-back transforms; remaining Doors98/Sandbox feature parity; full Espen Pro capture/codec/hardware parity; physical two-device DUO invitation/gameplay/adverse-network reconnect; human Food Foundry and Spark Palace product playtesting; real-device accessibility/performance review; populated backup/restore and interrupted-restore rollback; independent security review; production baseline/recovery reconciliation; reproducible signed release artifact; explicit production authorization and live-site verification.

PR #56 remains open/unmerged. The main branch, production hosting, DNS/Cloudflare, caches and visitor-owned data remain untouched.


## 43. DUO legacy profile preferences, backup/restore and malformed-data acceptance  -  14 December 2026

**Verified application source:** `7f2dcc90842d0ce31f4298b75ddbf1063908c5f4`  
**Branch:** `rebuild/curioid-2.0-foundation`  
**PR:** #56, open and unmerged

### Test coverage added

The source-only change is in `v2/scripts/verify-duo-browser.mjs`; no DUO game/runtime or legacy compatibility bytes changed.

- The synthetic `duo-ultra-v2` profile now includes and asserts all persistent top-level preferences: name, friend, bot difficulty, `soundPreferenceSet`, mute state, animations, volume and sort order, both in the migrated profile and UI controls.
- The browser exports a real `duo-backup.json`, checks its DUO/version envelope and exact normalized profile payload, changes preferences, then restores the export via the actual file-input/confirmation path.
- Backup restore is read back across the profile: identity, preferences, counters, favorites/recents, history, per-game stats, saved match, best-of series, Arcade Night and daily challenge. The old `duo-ultra-v2` bytes must remain identical.
- A separate isolated browser context seeds malformed legacy values: invalid names/friend names, unknown bot/mode, negative and oversized counters, duplicate/unknown game IDs, invalid history records, alias statistics, incompatible saved match/series/Arcade Night, malformed challenge dates/counts, invalid preference values and volume/sort out of range. Assertions verify bounded/canonical defaults, rejected sub-schemas, reduced-motion fallback and preservation of the original source bytes.
- Metadata-only historical results remain explicitly non-replayable; the test does not invent actions or fabricate a replay.

### Exact-head verification

Both required workflows completed successfully on the same source commit:

- Push [49392086751](https://github.com/stelioswinters/curioid/actions/runs/49392086751): **success, 76/76 steps**.
- Pull request [49392101412](https://github.com/stelioswinters/curioid/actions/runs/49392101412): **success, 76/76 steps**.

Temporary Actions artifacts from the push run:
- [Combined static release candidate](https://github.com/stelioswinters/curioid/actions/runs/49392086751/artifacts/16809858053), 7,825,972 bytes.
- [Four-viewport visual comparison](https://github.com/stelioswinters/curioid/actions/runs/49392086751/artifacts/16809273041), 4,641,976 bytes.

### Remaining DUO and release work

The new coverage closes preference/profile-envelope and user-driven backup/restore acceptance for the tested synthetic legacy fixture. It does not complete all game-specific legacy snapshot/action schemas across all 78 games, nor real separate-device invitation/gameplay/reconnect over an adverse network. Those remain open alongside the full app-by-app legacy localStorage/IndexedDB/OPFS/Blob/file-handle inventory and versioned read-back transforms, human/device/accessibility/product review, independent security review, populated restore rollback, production baseline reconciliation and explicit deployment authorization.

PR #56 remains open/unmerged. `main`, production hosting, visitor data, DNS/Cloudflare and caches remain untouched.


## 44. DUO all-eligible saved-match page-reload/resume matrix  -  15 December 2026

**Verified application source:** `315b969c67d3cf1fa03c1e934a53f04d780e7253`  
**Branch:** `rebuild/curioid-2.0-foundation`  
**PR:** #56, open and unmerged

### Implementation and regressions

The DUO 78-game source audit now attaches the validated post-action saved-match fixture to each eligible report row. The browser test writes every fixture to the actual profile storage owner, reloads the route, invokes `resumeSavedMatch`, then asserts the exact game ID, action count, game-specific snapshot and retained saved-match envelope. The test asserts the unique resumed fixture count equals the eligibility count from the full audit.

The first run surfaced an actual restore-path problem: backup import reported success before its lock-protected save/read-back finished, and the bot selector did not reflect the imported profile. The generated DUO 2.1 route now refreshes that control, awaits `saveStore()`, requires a verified read-back and only then reports success.

The per-game matrix then exposed randomized-opening assumptions in five snapshot validators. Tic-Tac-Toe and Connect Four were already corrected in the 2.1 builder. Gomoku, Domineering and Hex now also derive valid count/turn parity from `api.firstPlayer`, which is reconstructed from the stored seed. The original legacy root `duo.html` and 14 source-pinned modules remain unchanged; all five corrections are explicit generated transforms checked by both the builder and static verifier.

### Exact-head verification

Both required workflows passed on the same source head:
- Push [49428263149](https://github.com/stelioswinters/curioid/actions/runs/49428263149): **success, 76/76**.
- Pull request [49428273308](https://github.com/stelioswinters/curioid/actions/runs/49428273308): **success, 76/76**.

Temporary Actions artifacts from the push run:
- [Combined static release candidate](https://github.com/stelioswinters/curioid/actions/runs/49428263149/artifacts/16827034999), 7,827,088 bytes.
- [Four-viewport visual comparison](https://github.com/stelioswinters/curioid/actions/runs/49428263149/artifacts/16827124733), 4,642,800 bytes.

### Remaining gates and next code priority

The all-eligible DUO saved-match reload/resume matrix is closed for games that expose the current post-action saved-match contract. This is not a claim that every historical game action-log representation or every game without that contract has a full legacy migration fixture. Physical two-device invitation/gameplay/reconnect over an adverse network remains a manual device gate.

Next engineering priority is the app-by-app storage inventory and read-back work: exact localStorage keys and dynamic key families, IndexedDB databases/object stores/version owners, OPFS directory/file-name boundaries, Blob and file-handle references, owner isolation, bounded transforms and post-transform read-back. Keep the current preflight read-only; do not turn it into automatic visitor migration.

PR #56 remains open/unmerged. The main branch, production hosting, visitor-owned data, DNS/Cloudflare and caches remain untouched.


## 45. Source-owner storage inventory batch 1  -  15 December 2026

The active priority from the preceding DUO checkpoint was the app-by-app legacy storage inventory. This batch advances that work without touching visitor data or changing any application write owner.

**Changed files:**
- `v2/src/lib/storage/legacy-readers.ts`: source-backed exact-key expansion, explicit dynamic desktop/local-service key families, and an explicit non-portable store classification for the historical Doors98 `handles` object store.
- `v2/scripts/verify-storage.mjs`: source-owner checks for shared/site, Doors98, Creative Tools, Food Foundry, Curioids and Visitor Toolbox; exact/dynamic-key read fixtures; rejection tests for lock names, malformed dynamic keys and browser-bound handles.
- `v2/docs/migration/legacy-storage-inventory.md` and `v2/docs/app-inventory/README.md`: corrected Visitor Toolbox ownership and documented the new source findings and remaining gaps.
- `ROADMAP.txt`: this checkpoint and the next storage-audit priority.

### Confirmed findings

- Visitor Toolbox stores five independent localStorage values (`curioid.toolbox.notes.v1`, `tasks`, `tickets`, `drafts` and `bookmarks`). Its `curioid:visitor-toolbox:storage:v1` string is the Web Locks coordination name and must not be read as a data key.
- Doors98 C: database `Doors98_C_Memory` version 2 includes the historical `handles` store in its source/backup schema. The application upgrade clears that store because it contains browser-bound filesystem handles. The 2.1 read-only descriptor explicitly refuses it and approves only `items` and `restoreJournal`.
- The storage preflight now explicitly catalogs additional app-owned exact keys and three bounded caller-supplied dynamic key families, while retaining strict non-enumerating read-only behavior.

### Verification and safety state

Tests have been expanded but exact-head GitHub Actions results are pending for this batch. The preflight does not create missing databases, request an upgrade, enumerate localStorage, write/delete data or start migration. PR #56 remains open/unmerged. The empty-tree `main`, production hosting, visitor data, DNS/Cloudflare and caches remain untouched.

### Remaining priority sequence

1. Reconcile all extension/app-specific IndexedDB creators and database schema versions.
2. Inventory every OPFS root and filename generation (including Aether's historical formats).
3. Map Blob, FileSystemFileHandle and FileSystemDirectoryHandle values across Browser Vault, Desktop files, Exchange, UMBRA and Doors98; separate content bytes from reconnect-only capabilities.
4. Add owner-approved bounded/versioned transforms and exact destination read-back fixtures without removing original keys or data.
5. Keep human, device, accessibility, independent security, populated restore/rollback, production-baseline, authorization and live-deployment gates open until separately accepted.


### CI corrective iteration  -  15 December 2026

The first push workflow (#49435132681) reached the storage ownership contract and failed one source-attribution assertion: the Doors98 backup-store map is declared in shared `projects-core.js`, not the Doors98 application module. The test now checks each fact against its actual owner module, and a complete explicit assertion covers all newly added localStorage allowlist entries. The browser test matrix had been skipped because the source-contract gate stopped first. Await both corrected exact-head workflows before declaring this batch verified.


## 46. Source-owner inventory and binary-boundary batch 2  -  15 December 2026

**Branch:** `rebuild/curioid-2.0-foundation` / open PR #56.

### Source findings added

- Shared Kernel: audit summaries, imported manifest metadata and sandbox-discovery progress.
- Shared legacy backup: retired `clipboard-board-v1`, `desktop-shell-v1` and `desktop-window-session-v1` remain user-controlled recovery values.
- Doors98: companion chat/memory/preferences/position, notes, registry, clipboard, archive, atlas visits, field/utility/task records, editor draft generations, world clocks and high-score state were missing from the first static inventory.
- Dynamic records: declarative installed-app data is keyed by a validated app ID; Language Studio has four runnable-format draft keys plus bounded source-only draft suffixes.
- Aether: legacy OPFS files are `aether-assets-v1/<workspace-id>.bin`; IDB `assets` holds metadata and a Blob fallback is used if OPFS storage is unavailable. The source ID shape and the existing 64 MiB per-file / 120 MiB total / 5,000-file backup caps are now documented alongside the source checks.
- CURIOID 2.1: content-addressed project assets reside under `curioid-v2-assets/<appId>/<namespace-sha256>/<blob-sha256>.blob`, with SHA-256 and size read-back. Espen Pro uses this service for `File`/`Blob` media up to 256 MiB.

### Explicit non-portable state

Provider grants, field permissions, permission epochs/revocation, Doors98 trusted-publisher registrations, system restore/import journals and Web Locks strings are not app content and are never added to the reader allowlist. Browser filesystem handles are reconnect-only; a structured-clone record containing a handle is not proof of portable file content.

### Changes

`v2/src/lib/storage/legacy-readers.ts`, `v2/scripts/verify-storage.mjs`,
`v2/docs/migration/legacy-storage-inventory.md`,
`v2/docs/app-inventory/README.md`, `ROADMAP.txt` and this handover.

### Verification status

Batch 1's corrected push and PR workflows passed on exact head
`fdc9681f7b85dacbf568ff9cac74b31e3f86ab3d` (runs #49435386860 and #49435393305).
Batch 2 passed both exact-head workflows on `bd237547e869186a661e72dc46d43d1d72977495`
(push #49436593853 and PR #49436599636). No production or visitor data was modified.

### Next tasks

1. Reconcile all remaining legacy extension/app-owned IndexedDB creators and persistence keys; avoid re-auditing completed owner modules.
2. Build binary-preserving tests for Blob, File and typed-array records with source/destination hash/read-back, and detect nested filesystem handles before any transform.
3. Add owner-approved schema transforms and app-level fixtures with exact source snapshots and destination read-back; retain original records for rollback.
4. Keep physical-device, accessibility, human acceptance, independent security, populated restore/rollback, production baseline, authorization and deployment gates open until independently verified.


## 47. Binary portability inspection and round-trip batch 3  -  15 December 2026

The latest source owner/OPFS inventory batch (commit `bd237547e869186a661e72dc46d43d1d72977495`) passed both exact-head push and pull-request workflows. The push run #49436593853 and PR run #49436599636 were green; the full registry/build/browser suite passed on that exact head.

This batch adds:
- `inspectLegacyValuePortability()` to classify nested Blob/File/ArrayBuffer/typed-array/DataView values and locate nested browser file/directory handles without invoking getters or permission/file APIs.
- Fail-closed handling for cyclic references, uninspectable accessors, depth and node limits.
- Tests that run Blob/File/typed-view/DataView bytes through backup and restore, verifying SHA-256, byte length and exact destination bytes.
- Updated migration and app-inventory notes documenting that File names/lastModified are owner metadata and filesystem capabilities require reconnection.

The reader remains non-enumerating and read-only; the test does not enable migration or mutate visitor data. Batch 3 requires exact-head push and PR checks before it is considered verified.

**Next priority:** Verify any remaining extension/app-owned source storage creators, then add a separate owner-authorized, per-app transform preflight with source snapshots, preserved originals, verified destination read-back and rollback. Do not copy filesystem handles, provider grants or trust state.


## 48. Binary portability inspection and round-trip batch 3  -  15 December 2026

This batch implements the next handover priority without turning on automatic visitor migration.

**Implementation**
- `v2/src/lib/storage/legacy-readers.ts`: exported `inspectLegacyValuePortability()` recursively inspects caller-provided structured-clone values, reports Blob/File/ArrayBuffer/typed-array/DataView paths and sizes, and detects nested FileSystemFileHandle/FileSystemDirectoryHandle instances.
- The scanner never invokes user-defined getters, `Symbol.toStringTag`, permission methods, file reads or directory operations. Getter/proxy errors and max-node/max-depth truncation fail closed.
- `v2/scripts/verify-storage.mjs`: tests nested capability paths; verifies the scanner makes no filesystem/permission calls; checks Blob/File/typed-view/DataView metadata; and sends exact source bytes through backup, manifest validation, restore-as-Blob and destination SHA-256/byte read-back.
- The File name and `lastModified` remain in the owning project record and are checked separately from the binary asset bytes.
- Migration inventory and application inventory document the reconnect-only and verified binary-transfer boundaries.

**Verification state**
- Exact-head push and PR workflow results are pending for the new batch. Do not mark the batch complete until both run on the same commit and pass all source, type-check, build, real OPFS and browser-responsive steps.
- No visitor storage was opened or modified. The existing source remains the compatibility owner.

**Next tasks**
1. Finish any remaining source-owner checks for extension/app-specific IndexedDB creators and structured-clone values; do not repeat the already-audited owners.
2. Design a per-app, explicitly authorized migration preview that captures exact source snapshots, uses bounded versioned transforms, detects non-portable handles and writes only to the owner's destination namespace.
3. Add exact destination record/asset read-back and source-preservation/rollback fixtures before any production pilot. Keep automatic migration disabled.
4. Keep human, device, accessibility, independent security, populated restore/rollback, production-baseline, authorization and deployment gates open until separately accepted.


### CI corrective iteration  -  batch 3 array paths

The first exact-head push/PR runs (#49451563376 and #49451568414) reached `check:storage` and failed one expected-path assertion: array index paths used quoted property notation. The scanner now emits numeric array indices without quotes and keeps quoted notation for ordinary object keys. The previous run stopped before build/browser suites; no visitor storage was touched. Require both exact-head workflows to pass after this fix.


## 49. Current 2.1 app-save and destination-store inventory batch 4  -  15 December 2026

**Current source findings**
- Sound Garden: `curioid-frequency-garden-v2` is saved garden state; `curioid:frequency-garden:v2` is a Web Locks coordination name only and is excluded.
- Six embedded game save owners are included as exact values: `liminal_vault_v3`, `pale_canopy_save_v10`, `pale_canopy_save_v10_backup`, `quiet_wing_v2_save`, `curioid_resonance_progress_v1`, `stillwater_archive_v1`, and `until_0559_save_v2`.
- Creative Studios' per-owner workspace mode setting is covered by the exact-key-only `curioid-workspace-mode-v1:<experienceId>` pattern.
- Creative Studios `curioid-creative-studios-v2` is version 1 with an `artifacts` store and two indexes. It is a new 2.1 destination store, explicitly tested as absent from the legacy source allowlist.

The read-only key reader now has exact fixture values for every current app key above. No prefix enumeration or live storage was used.

**Batch 3 strict-type correction**
The first source-scan CI workflow for scanner commit `883e44c` revealed two TS errors because Reflect property keys are `string | number | symbol` while the path regex expected a string. The scanner now converts property keys to strings for both numeric array and identifier checks; this preserves numeric array notation and strict type-checking.

**Verification:** Current exact-head push/PR results are required before closing batches 3 and 4. No production or visitor data has been opened or modified. Keep the compatibility owner active and automatic migration disabled.

**Next priority:** Explicitly owner-authorized per-app transform preflight, exact source snapshot, bounded/versioned transform, destination record/asset read-back and source-preserving rollback. Add these contracts one owner at a time; keep browser-bound permissions/handles excluded.


## 50. Owner-authorized migration transaction foundation  -  15 December 2026

The branch entered this batch at verified source head `828abb8dbf5bac4cd5fc4db7814e5909b31a1381`; exact-head push/PR workflows #49452327984 and #49452334658 both passed 76/76 steps.

### New implementation

- `v2/src/lib/storage/migration-preflight.ts` adds a generic owner-specific migration preview/commit primitive. The owning app explicitly supplies the exact source snapshot, transform ID, source schema version, destination AppStorage contract and validator.
- The preview hashes and freezes the raw source snapshot and transformed payload, uses canonical JSON SHA-256, rejects non-portable capabilities and bounds each JSON value to 4 MiB.
- Commit requires explicit user approval, exact source re-read, deterministic transform re-execution and a durable safety-snapshot callback before destination writes. It re-checks the legacy source after destination read-back and never deletes or rewrites source data.
- Destination commit uses revision-checked compare-and-put. A failed verification restores an existing destination payload with compare-and-swap or removes a newly inserted record with the new owner-scoped compare-and-delete primitive. Rollback never overwrites a concurrent destination edit.
- `v2/src/lib/storage/driver.ts` and `app-storage.ts` expose the atomic owner-scoped compare-and-delete needed for safe rollback.
- `v2/scripts/verify-storage.mjs` covers explicit approval, preview non-mutation, snapshot preservation, stale-source refusal, uninspectable-value rejection and both rollback branches.
- `v2/scripts/verify-storage-browser.mjs` covers a real IndexedDB migration commit, persisted safety-snapshot ordering, destination read-back and stale/current revision deletion.
- `v2/docs/migration/legacy-storage-inventory.md` records the explicit migration boundary.

### Verification status

The batch implementation and strict TypeScript correction are committed through `e3a83b4a6276ee20a4e1a54a1dfc0bd5b0a2bf89`. Exact-head push [#49470802754](https://github.com/stelioswinters/curioid/actions/runs/49470802754) and PR [#49470810471](https://github.com/stelioswinters/curioid/actions/runs/49470810471) both passed all 76 workflow steps, including source contracts, TypeScript/build, Chromium/IndexedDB/OPFS, the full responsive application matrix, accessibility audit, combined release assembly and visual artifacts. The initial attempt on `2509981` found one strict indexed-access TypeScript error; `e3a83b4` fixes it. No live visitor storage was read or modified. The reusable migration primitive remains opt-in; no app migration has been switched over yet.

### Next action

Next code batch: replace Borrowed Gravity's existing silent copy of `curioid-borrowed-gravity-best` with a clear owner decision backed by the new transaction utility. Persist the exact source and previous destination to a separate record in the same owner namespace before writing the profile; verify both records and the unchanged legacy key; test skip, stale-source and rollback behavior. Keep the change limited to this one small JSON migration. Continue physical-device, accessibility, human product, independent security, full inventory, populated backup/rollback, production-baseline reconciliation, explicit authorization and deployment gates as separate work.


## 51. Borrowed Gravity migration pilot  -  exact-head verified 15 December 2026

Verified branch head `477d32887d1409cba42a21942c92cad0d6115ee6`. Push #49474396600 and PR #49474402481 both passed all 76 workflow steps.

Borrowed Gravity no longer silently copies `curioid-borrowed-gravity-best` when its profile is absent. It presents explicit import or start-fresh choices. Import uses the owner-specific, versioned transaction helper, exact-key source snapshot, SHA-256 review and commit-time source re-read. The app persists and reads back a same-owner safety record with the exact source and previous destination state before writing its profile, then verifies destination owner/schema/payload and source preservation. The legacy key remains unchanged. Stale source/destination changes are rejected without writes; a valid profile created by another tab is loaded rather than overwritten.

The browser test verifies no profile/backup before a user choice, explicit import and live score continuity, owner-scoped durable backup, exact read-back, fresh start, source mutation refusal, game input, keyboard, touch and phone layout.

The combined six-game mobile test exposed a brittle Stillwater assertion: it inspected the transient active-wave list, whose items expire quickly. Stillwater now reports a bounded cumulative pulse-emission count in its diagnostics; the combined and standalone browser tests assert that a touch emitted a pulse. No game rules, visuals, persistence format or controls changed.

**Next code action:** apply the same carefully scoped migration protocol to The Room Remembers' `curioid-room-remembers-best`. Its live game best-score state must update after import as well as its stored workspace. Retain independent owners, exact source checks and source-preserving backups.

Keep these non-code gates open: human product acceptance, physical/two-device testing, broader accessibility and performance review, independent security review, populated backup/restore and rollback, production baseline reconciliation, explicit production authorization and live deployment verification. No merge, production rollout or visitor-data operation has occurred.


## 52. The Room Remembers and KINETA explicit migration acceptance  -  15 December 2026

**Application source head:** `957ac77a8b1495db4bed8baac205b6cfcfd72799`  
**Exact-head push:** [#49480956147](https://github.com/stelioswinters/curioid/actions/runs/49480956147), success, 76/76 steps.  
**Exact-head pull request:** [#49480962464](https://github.com/stelioswinters/curioid/actions/runs/49480962464), success, 76/76 steps.  
**PR #56:** open and unmerged. `main` and production remain unchanged.

### The Room Remembers owner migration

- Verified the app-specific v1 transform for exact legacy key `curioid-room-remembers-best` using the shared owner-authorized preview/commit transaction.
- No destination record or safety backup is written before the explicit Import previous best / Start fresh choice.
- Import re-reads the exact source at commit, stores and reads back a durable same-owner safety record before the profile write, uses revision-checked destination commit, and verifies owner/schema/payload plus unchanged source after read-back.
- The live game best-score display is synchronised immediately from the imported workspace; the legacy key remains unchanged.
- Stale source/destination changes fail closed. Fresh-start creates a zero-best profile without importing or writing a migration safety snapshot. Existing valid cross-tab profiles are preserved.
- Chromium acceptance covers explicit import, fresh start, source mutation refusal, owner-scoped backup and read-back, gameplay sequence growth, saved score reload, responsive phone layout, touch input and browser-error checks.

### KINETA lifecycle correction and owner migration acceptance

- Fixed the strict TypeScript build failure in `kineta-hyperion-engine.js`: the no-canvas fallback now returns the same pause/resume/dispose controller shape as the normal runtime.
- Added a static regression assertion to `verify-kineta-hyperion.mjs`.
- KINETA's explicit import covers both `kineta-hyperion-champions-v1` and `kineta-hyperion-stride-record`, using bounded versioned transforms, exact source re-read, a same-owner durable safety record, destination read-back and source preservation.
- Chromium acceptance confirms no storage writes before user choice; successful champions/Stride import and preserved original keys; fresh-start with no import backup; malformed-source fail-closed recovery; stale-source refusal before writes; six-mode operation; champion save and phone layout.
- Both push and PR full matrices passed the KINETA browser step (54) and The Room Remembers browser step (61). Curioids continuity step (62) also passed.

### Release artifacts and scope

- Combined static release artifact from the exact push run: [download](https://github.com/stelioswinters/curioid/actions/runs/49480956147/artifacts/16850693730), 7,883,139 bytes.
- Four-viewport visual comparison: [download](https://github.com/stelioswinters/curioid/actions/runs/49480956147/artifacts/16851378214), 4,641,986 bytes.
- These are CI artifacts, not a production deployment. The test data is synthetic; no production visitor storage was opened or modified. Legacy source keys remain read-only and available for recovery.
- This is an app-specific opt-in migration implementation, not a blanket visitor-data migration. A live cutover must preserve the same-origin access boundary and wait for production-baseline reconciliation, user/owner authorization, rollback readiness and release acceptance.

### Next code priority

Continue the remaining app-by-app storage migration mapping and choose the next exact owner from the source inventory. Preserve original save owners where they remain authoritative; introduce a new workspace only when an app-specific transform and acceptance test demonstrate a safe benefit. Do not blanket-copy prefixes, merge unrelated owners, or delete legacy keys. Keep the remaining human/device, accessibility, independent security, populated restore/rollback, production-baseline, authorization and deployment gates open.


## 2026-12-16 continuation handover

### Completed in this session
- Doors98 added seven fully native arcade programs: `tetris`, `flappy-bell`, `match-three`, `space-invaders`, `asteroids-mini`, `doodle-hop`, `bubble-pop`.
- Updated `v2/src/experiences/doors98-arcade-next-batch.ts`, `v2/src/pages/apps/doors98/index.astro`, `v2/src/experiences/doors98.ts`, `v2/src/data/doors98-programs.json`, `v2/scripts/verify-doors98.mjs`, and `v2/scripts/verify-doors98-browser.mjs`.
- Native catalogue is 53 / 186 (133 catalogue entries remain). This is not a percentage for the whole CURIOID 2.1 migration.
- Added validated one-way import of four original local best-score keys into Doors98-owned records; source keys remain unchanged. Added atomic compare-and-put and read-back verification.
- Fixed host native-view count and program launch allowlist. Scoped Memory Match and Window Pairs browser assertions to their own views to prevent cross-module selector collisions.
- Added rule-level and Chromium interaction coverage for all seven new games.
- Verified green: source contracts, strict TypeScript/static build, imported-game desktop/mobile checks and Doors98 Chromium acceptance (including the seven new game panels and legacy-score preservation).
- A full PR run later failed at the unrelated Chroma Loom iframe acceptance because it observed the initial about:blank frame before navigation. Updated `v2/scripts/verify-chroma-loom-browser.mjs` to wait for the real same-origin route and completed document. This correction is on the active candidate branch; the latest full push/PR workflows still need final verification.

### Exact next actions
1. Check the latest candidate branch head and ensure both push and PR workflows target it. Finish the full acceptance chain and fix actual failures.
2. Resume Espen Pro editor parity. Prioritize exercised, user-visible editing operations: presets and reversion; callout/title/lower-third/blur/spotlight overlays; Auto Zoom; keyframe removal and clearing; clip label and track changes; export FPS/bitrate settings. Extend Chromium tests before changing working features.
3. Continue the roadmap's legacy C: migration and v86 hardware/boot work.
4. Keep updating this file and ROADMAP.txt after each verified batch. Candidate branch only; no main merge or deployment without explicit authorization.


## 2026-12-16 verified continuation - ten-tool Doors98 batch

### Completed
- Added native Doors98 views and controllers for `base64-lab`, `url-toolkit`, `text-analyzer`, `date-calculator`, `html-entity-tool`, `ascii-studio`, `password-generator`, `colour-palette`, `contrast-checker` and `csv-cleaner`.
- New module: `v2/src/experiences/doors98-tools-batch.ts`.
- Updated host lifecycle and native view guard in `v2/src/experiences/doors98.ts`.
- Added ten views and shared responsive tool styling in `v2/src/pages/apps/doors98/index.astro`.
- Promoted those ten IDs to `native-2.1` in `v2/src/data/doors98-programs.json`.
- Extended `v2/scripts/verify-doors98.mjs` with utility tests and module/host/local-processing contracts.
- Extended `v2/scripts/verify-doors98-browser.mjs` with Chromium scenarios for all ten tools. The CSV output assertion normalizes textarea line endings across browsers.
- Catalogue now contains 63 native 2.1 programs and 123 legacy-only programs out of 186.

### Verification
- Fixed one verifier mismatch: the source uses the alias `cryptoApi.getRandomValues`, so the test now validates that exact secure API.
- Exact candidate commit `55343317ae40066eb7ee7125f349be4619e9f805` passed the push workflow and PR #56 workflow.
- Both workflows completed all 76 steps successfully. This includes strict TypeScript/static build, combined static release route checks, native Doors98 and hosted Sandbox Chromium acceptance, and the broader application/storage/responsive acceptance suites.
- No merge to `main` and no deployment performed.

### Previous batch and continuation
1. The ten local file/data utilities (Image Metadata, File Splitter, CSV Analyzer, Image Compressor, File Converter, Scientific Calculator, Colour Vision Lab, Backup Verifier, Clipboard Bridge and Keyboard Map) were already implemented in the candidate and must not be repeated.
2. The current grouped Doors98 migration is the 12-program SCIENCE LABS tranche, recorded below.
3. Keep each program inside the shared host with a dedicated view, bounded local processing, preserved source data and unit plus Chromium acceptance.
4. After the Science Labs batch, continue with the 17-program SYSTEM group and then the roadmap's legacy C: migration and v86 parity.
5. Keep this branch separate from `main`; no merge or deployment without explicit authorization.

## 2026-12-16 continuation: reconcile Doors98 batch and expand Espen Pro acceptance

- Reconciled the handover against the pre-update candidate commit 130d20252778396e3072f7c05a286094092d7bd1: the previous "next ten utilities" tranche was already implemented in the tree. Do not recreate it.
- Doors98 now has 73 native 2.1 programs out of 186; 113 remain migration-pending. The completed tranche is Image Metadata, File Splitter, CSV Analyzer, Image Compressor, File Converter, Scientific Calculator, Colour Vision Lab, Backup Verifier, Clipboard Bridge and Keyboard Map.
- These ten utilities use v2/src/experiences/doors98-file-utility-batch.ts, dedicated screens in v2/src/pages/apps/doors98/index.astro, shared Doors98 host lifecycle integration, catalogue entries and focused unit/Chromium assertions. They perform browser-local work and retain explicit import/export boundaries.
- Espen Pro already contains the roadmap-listed implementation for overlay variants, Auto-Zoom, keyframe removal/clear-all, clip label and track selection, framing/stage presets and export configuration. The existing editor browser verifier did not exercise these paths. The current batch expands v2/scripts/verify-espen-pro-editor-browser.mjs to validate these controls, including measured 24 fps and 18 Mbps values passed to the actual browser export APIs.
- The verifier addition and this handover update require fresh focused and full exact-head push/PR checks on the resulting commit. Earlier workflow results do not certify a new SHA.
- Next code-first priorities after verification: finish source-preserving legacy C: selective migration, then native v86 Virtual PC parity. Continue the wider Espen Pro parity review only where tests demonstrate a real remaining gap.
- Keep main, production hosting, DNS, caches and deployment unchanged. PR #56 remains the integration candidate; no merge or deployment without explicit owner authorization.

## 2026-12-16 CI correction: Doors98 image fixture diagnostic

- The first exact-head candidate workflow reached the Doors98 Chromium journey but timed out during Image Metadata's post-upload inspection assertion.
- The earlier assumption that the reused 1×1 PNG bytes were a valid decode fixture was incorrect; Chromium rejected them during image inspection.
- The verifier now generates a standards-valid 1×1 RGBA PNG at runtime using deflate-compressed pixel data and CRC-checked PNG chunks. A bounded 10-second failure path still reports the actual Image Metadata status, report and selected-file count.
- This is a verifier correction; do not mark the Doors98 file utility batch fully accepted until the fresh exact-head push and PR workflows pass.
- The Espen Pro control acceptance expansion is in the same candidate branch. All current workflow conclusions must match the final branch SHA.


## 2026-12-16 grouped Doors98 SCIENCE LABS migration

### Implemented
- Promoted 12 original catalogue entries from \`legacy-only\` to \`native-2.1\`: \`pendulum-lab\`, \`orbit-desk\`, \`spectral-lab\`, \`molecule-desk\`, \`cellular-desk\`, \`probability-desk\`, \`signal-scope\`, \`weather-station\`, \`afterimage-lab\`, \`data-forge\`, \`checksum-lab\` and \`chart-room\`.
- Doors98 count is now 85 native / 101 migration-pending out of the preserved 186-program inventory.
- Added \`v2/src/experiences/doors98-science-labs-batch.ts\` with numerical models, bounded parsers, local file hashing, Key Ring read/write integration and complete controller lifecycle handling.
- Added 12 dedicated native views and responsive styling in \`v2/src/pages/apps/doors98/index.astro\`. Updated the shared host allowlist, 77-view contract, open/close/pause/resume/save/dispose handling in \`v2/src/experiences/doors98.ts\`.
- Pendulum Lab includes a damped finite-angle simulation and corrected period estimate. Orbit Desk uses velocity-Verlet integration and energy classification. Spectral Bench calculates frequency and photon energy. Molecule Registry computes elemental formula and molar mass. Cellular Desk supports Conway, HighLife, Day & Night and Seeds rules with a wraparound grid. Probability Desk runs bounded Monte Carlo samples. Signal Scope renders and exports sampled waveforms. Room Weather Simulator is deliberately synthetic and clearly says it is not a live forecast. Afterimage Lab generates and saves local PNG plates. Format Bench formats/minifies JSON and CSV. Checksum Lab hashes user-selected local files or verified C: Keys with SHA-256. Chart Room validates two-column numeric CSV and exports SVG/PNG, with optional new-Key saving.
- Added unit contracts for all 12 launch IDs and pure numerical/data helpers. Added one Chromium journey per new program, including a known SHA-256 fixture for the bytes "abc".
- Replaced the malformed image fixture in the existing Image Metadata test with a valid generated PNG. The test image now has a correct PNG signature, IHDR/IDAT/IEND chunks and CRC-32 values.

### Verification status
- Code and verifier changes are committed on the candidate branch. The current exact-head push and pull-request workflows are the only CI evidence that can accept this batch.
- Do not infer completion from an earlier SHA or mark the migrated programs accepted until both workflows pass and the browser suite reports all 12 Science Labs journeys.
- No merge, production deployment, DNS change or live-site modification is authorized.

### Next code batch
- Continue with the remaining 17-program Doors98 SYSTEM group: Settings, Task Manager, Program Manager, Network Console, Terminal, Help, Defrag, Archive Cabinet, Registry Editor, Print Queue, Device Manager, System Restore, Passphrase Lab, Cipher Room, Password Studio, System Dashboard and Startup Manager.
- Preserve owner-scoped Key Ring data and keep legacy-only entries pending until their actual behavior and browser journey are implemented.

## 2026-12-16 exact-head CI correction: native inventory verifier

- Commit 77298c6efec82f6edefe68d0299c45901866bd6d correctly added the 12 Science Labs IDs to the Doors98 manifest and changed native/pending totals to 85/101.
- Its first push and PR workflows reached the static Doors98 verifier and failed because the verifier's independent `nativeProgramIds` allowlist still contained only the previous 73 native IDs. This was an outdated test expectation, not a TypeScript compiler error.
- Updated `v2/scripts/verify-doors98.mjs` to include all 12 Science Labs IDs in that allowlist. The exact-head workflows must now be rerun and pass the native inventory, numerical tests, full Chromium journey and TypeScript/static build.
- The prior image metadata fixture was replaced in the same migration batch with a generated standards-valid one-pixel PNG; browser acceptance must confirm the original timeout is resolved.
- Continue to the 17-program SYSTEM group only after this corrected Science Labs head passes its focused and full exact-head checks.

## 2026-12-16 CI follow-up: second stale Doors98 catalogue count

- The first corrected run passed the 85-ID native allowlist but found a later independent assertion at line 837 still expecting 73 native programs. The assertion has now been updated to 85 in the candidate verifier.
- Exact-head push/PR checks must be rerun after this update. The earlier failed workflows are historical evidence only and do not certify the current SHA.

## 2026-12-16 exact-head CI correction: Science Labs compile errors

- After the native catalogue verifier reached the build gate, exact-head CI identified Astro parsing of literal JSON braces in the Format Bench textarea sample. Replaced the sample's braces with HTML character references so the textarea receives identical JSON text without Astro interpreting it as template expressions.
- Strict TypeScript identified optional-index values in molecule atom counts and procedural palettes, plus a typed-array backing-buffer generic mismatch in Cellular Desk. Added explicit zero/fallback values, a fixed four-colour palette contract and `Uint8Array<ArrayBufferLike>` for evolving simulation state.
- Re-run both exact-head push and PR workflows on the correction commit. Science Labs remains pending acceptance until build, focused unit tests, all 12 Chromium journeys and full workflows pass.

## 2026-12-16 exact-head CI correction: remaining strict TypeScript checks

- The next build passed the Astro parsing, molecule atom-count, typed-array backing-buffer and palette issues, then identified remaining strict-indexing and nullable state errors in Probability Desk, Room Weather Simulator and Chart Room.
- Probability sampling now updates indexed count slots through a guarded local index and uses a zero fallback for render/observed reads. Coin/die/two-dice modes consume only the random draws each experiment needs.
- Room Weather Simulator now has a safe fallback temperature for an unexpected selected index.
- Chart Room renders from a local, non-null parsed dataset and only writes that data into nullable cached state after parsing/export validation succeeds.
- Unused Pendulum toggle lookup removed.
- Added negative/non-integer molecule input tests and a Chromium acceptance assertion that Afterimage Lab saves the PNG as a new verified Key Ring entry, matching the button label. The Science Labs batch remains unaccepted until fresh exact-head push and PR workflows pass.

## 2026-12-17 exact-head CI correction: Clipboard Bridge asynchronous read

- The exact-head push and PR workflows on `ea3dd38b91b5f3081d8c53593da4329627337f5e` passed the 85-program Doors98 inventory, strict TypeScript/Astro build, combined static route assembly, Aether recovery, homepage, THROAT and One-Button Ritual checks.
- Both failed in the Doors98 Chromium journey at the Clipboard Bridge assertion immediately after clicking READ. The controller's write handler reports success only after compare-and-put and read-back verification; the read handler is asynchronous, while the verifier asserted the textarea value immediately after the click.
- Updated the browser acceptance to wait for both the restored private text and exact successful read status before asserting. This makes the test validate the completed async operation instead of racing it.
- Re-run both workflows on the new exact head. Do not mark the Science Labs batch accepted or proceed to the next SYSTEM migration until this full browser gate is green.

## 2026-12-17 Clipboard Bridge diagnostic follow-up

- Commit `b6e828a5565dd1a5e1a03d537364f25dfbe011cf` passed static build and the preceding Aether/homepage/THROAT/One-Button browser stages, but both exact-head workflows timed out at the read-completion assertion in the Doors98 Chromium journey.
- The previous wait checked only for the final successful status and the expected value. It did not expose whether the read handler was never entered, returned an empty record, or rejected.
- The controller now publishes `READING INTERNAL CLIPBOARD...` synchronously, then reports exactly one terminal result: verified read, empty clipboard, or the actual bounded error. The browser test waits for a terminal state and asserts both exact status and exact private text, so any remaining failure is diagnostic rather than an opaque wait.
- Re-run the exact-head push and PR workflows on the correction commit. Do not mark the Science Labs batch accepted or begin the SYSTEM promotion until the browser and both full workflows pass.

## 2026-12-17 Clipboard Bridge storage-scope proof

- The diagnostic UI state on commit `092ec269c77138f96bd6cfa1db00cc24a26e5a95` reports `INTERNAL CLIPBOARD IS EMPTY` after the write handler had reported save/read-back verification. The issue is therefore not a 5-second Playwright race.
- The write handler now captures the exact text at click time and performs an additional independent read-back comparison before showing success. The browser acceptance queries the exact IndexedDB record key for owner `dead-interface`, namespace `dead-interface/desktop`, record `internal-clipboard-text` immediately after save and again after the textarea is cleared.
- This identifies whether the payload is never committed, later overwritten, or the UI is using an inconsistent AppStorage instance. The test remains strict and does not substitute a different storage backend.
- Re-run both exact-head workflows. Keep the Science Labs batch unaccepted and defer the SYSTEM migration until the clipboard persistence contract and full app journeys pass.
