# CURIOID 2.0 Development Handover

**Checkpoint:** 13 December 2026, Europe/Athens  
**Repository:** `stelioswinters/curioid`  
**Active branch:** `rebuild/curioid-2.0-foundation`  
**Active PR:** [#56](https://github.com/stelioswinters/curioid/pull/56), open and unmerged  
**Latest application source head:** `31591f305d48bad4755a799aba8b6c9a6d36ffb6` (full exact-head CI pending)

This is the sole active implementation checkpoint. The 12 December checkpoint and older source-head test results remain historical evidence only. Git retains source and commit history.

## 1. Repository and release boundary

- `main` currently points to `8f141263aebb0f1571b0f8c90673138dd288fad3` (`Delete tethered void.html`, 12 December 2026 15:31 UTC). Its tree is still the canonical empty tree `4b825dc642cb6eb9a060e54bf8d69288fbee4904`. The earlier empty-tree checkpoint was `3855c3527db6b5ea1d71f32cba907b728f1c86a5`; existing main history advanced through `c1b8472720c0a273bb653736e512d1b423d05efa` before returning to an empty tree. This task did not modify or move `main`.
- Preserve the last complete GitHub source snapshot at `4fb229efa31144272f51c03135b5de3475507421` (v0.1.625) as rollback/recovery source.
- The recovered v0.1.628 Library archive contains 135 source files. Its ZIP and checksum sidecar agree at SHA-256 `1e4297373c0581fa62acb50f531bdd6de824297e12597b0da8439a69c0ee8fb3`. It is a local source candidate, not a pushed, merged or deployed release.
- The historical REVIVAL audit expected a different digest. The independently verified ZIP and sidecar digest above is authoritative for the Library archive.
- PR #56 is the sole active rebuild review. Its current base ref is `main` (the PR API base SHA is `3855c3527db6b5ea1d71f32cba907b728f1c86a5`) and its current head is the synchronized rebuild branch. Keep it open and unmerged until all applicable acceptance gates pass.
- No production merge/deployment, Pages configuration change, DNS/Cloudflare change, cache purge, visitor storage access or real visitor-data operation is part of this checkpoint.

## 2. Latest exact-head acceptance

The latest application source head at this checkpoint is
`e6741c877e76568a06774f3266562480710be3a2`.

- Push workflow [49047075001](https://github.com/stelioswinters/curioid/actions/runs/49047075001)
  was in progress and PR workflow
  [49047077001](https://github.com/stelioswinters/curioid/actions/runs/49047077001)
  was queued when this checkpoint was recorded.
- Exact-head full acceptance is PENDING. Do not mark the candidate CI-verified
  until both workflows finish successfully on the final application source.
- Earlier workflows on head `685f7459871c426d09f273a6a89b1c65cea7e80b`
  failed in the Field Notes browser suite for test-harness reasons:
  1. The test treated the text "NOT INSTALLED" as if installation had finished.
     Commit `685f7459871c426d09f273a6a89b1c65cea7e80b` now waits for the exact
     installed placement state and asserts that Open becomes enabled.
  2. The browser test seed ran in every frame and attempted to read
     localStorage inside intentionally opaque Sandbox previews. Commit
     `93f8332eaed4ff4148c5de959ce0c1618048836e` restricts the seed to the
     top-level test page. The preview sandbox remains without same-origin
     permission.
  3. After that correction, the second open of Field Notes timed out because
     the helper waited for the module shelf to be visible even when the
     requested-module route had already opened Field Notes automatically.
     Commit `31591f305d48bad4755a799aba8b6c9a6d36ffb6` checks whether the
     module mount is already active before waiting for the shelf. Product
     assertions remain intact.
- The previous exact-head KINETA workflows
  [49021755349](https://github.com/stelioswinters/curioid/actions/runs/49021755349)
  and
  [49021760089](https://github.com/stelioswinters/curioid/actions/runs/49021760089)
  passed all 47 steps on source
  `7fe558b00207b2f904ecfd19580855cb60663807`. This remains valid evidence for
  the KINETA batch only, not for the newer source head.
- The Threshold unit/browser checks and the complete 2.1 foundation batch are
  included in the pending exact-head workflow. Do not infer success from the
  fact that the source files are committed.

## 3. Implemented foundation

- Astro/Vite static shell configured for `/curioid/`.
- Homepage retains CURIOID's near-black/acid-lime identity and familiar discovery flow.
- Featured cards advance in groups of four on desktop, with responsive tablet and phone layouts and no autoplay.
- Canonical registry has six discovery categories, 54 primary experiences and 15 nested studio modes, plus stable IDs, aliases, parent relationships, featured order and cross-lists.
- Typed app manifests and lifecycle host cover ownership checks, duplicate-mount prevention, pause/resume/save, abort handling, cleanup and failed-mount recovery.
- IndexedDB and OPFS storage foundations, revision-protected app writes, content-addressed asset storage, versioned backup/restore and synthetic recovery tests are implemented.
- Same-path service-worker transition and offline-preservation coverage is implemented.
- The active branch includes recent CURIOID 2.1 foundation-alignment work for
  the canonical presentation-role map, four-card featured turns, Doors98
  settings acceptance and the safe Sandbox Field Notes module placement flow.
  The full combined batch remains provisional until exact-head CI passes.
- KINETA // HYPERION is integrated as a standalone CURIOID 2.1 experience with its original six-mode simulation, generated app entry, dedicated route, owner-scoped IndexedDB workspace and read-only legacy migration. Its exact-head unit, build and Chromium checks passed in both 47-step workflows above.

## 4. Accepted app migration scopes

Do not reopen these accepted batches without a concrete new defect or requirement:

- One-Button Ritual.
- Doors98 and the first Sandbox hosted lifecycle/storage integration slice.
- UMBRA standalone editor migration slice, including autosave and reload recovery.
- Echonoise plus THROAT integration, including shared pronunciation ownership, Voicebank Manager, Vocal Synth and four Music Arcade modes.
- Five added games: The Liminal Vault, Resonance, Until 05:59, The Quiet Wing and Tethered Void.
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

### Threshold infinite progression: implemented, CI pending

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
  state. The latest full workflow result is pending for source `31591f305d48bad4755a799aba8b6c9a6d36ffb6`.

## 5. Next implementation queue

1. **Finish exact-head acceptance for application source**
   `e6741c877e76568a06774f3266562480710be3a2`. Read the active push/PR
   workflow results once. If both pass, close this batch as CI-verified and
   do not reopen it without a concrete regression. If a failure remains,
   fix its root cause in one bounded batch and require fresh exact-head runs.
2. **Next feature: Food Foundry / Nourish 2.1 migration.** Its canonical ID is
   `food-alchemy` and it remains legacy-only in the games catalogue because
   the current entry has no `v2Path`. Preserve the non-punitive Discovery
   Lab, ingredient discoveries, recipe records, pantry, trash recovery,
   Kitchen Market progression and preferences. Port the separate deterministic
   six-day roguelite Expedition engine without coupling it to open-ended
   discovery. Read legacy keys `curioid-food-foundry-v2` and
   `curioid-food-foundry-v1` without deleting or rewriting their original
   bytes. Fail closed on malformed data and retain the original route until
   full feature and save-data parity is accepted.
3. Continue remaining portfolio route and feature parity across the 54
   canonical primary IDs and 15 nested modes, selecting apps by their actual
   source dependencies and migration complexity.
4. Complete Spark Palace's simple, low-maintenance retention loop and DUO's
   game catalogue/mobile presentation. Physical two-device DUO testing and
   human balance/enjoyment testing remain separate acceptance gates.
5. Complete accessibility, visual, real-device performance, offline/update,
   backup/restore, security, hosting and rollback gates. Generate the final
   source ZIP and checksum only from an accepted release commit.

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
