# CURIOID 2.0 Development Handover

**Checkpoint:** 13 December 2026, Europe/Athens  
**Repository:** `stelioswinters/curioid`  
**Active branch:** `rebuild/curioid-2.0-foundation`  
**Active PR:** [#56](https://github.com/stelioswinters/curioid/pull/56), open and unmerged  
**Latest application source head:** `22a0a42c3ab000c09beebb376662fc95b2b89250` (full exact-head CI pending)

This is the sole active implementation checkpoint. The 12 December checkpoint and older source-head test results remain historical evidence only. Git retains source and commit history.

## 1. Repository and release boundary

- `main` currently points to `8f141263aebb0f1571b0f8c90673138dd288fad3` (`Delete tethered void.html`, 12 December 2026 15:31 UTC). Its tree is still the canonical empty tree `4b825dc642cb6eb9a060e54bf8d69288fbee4904`. The earlier empty-tree checkpoint was `3855c3527db6b5ea1d71f32cba907b728f1c86a5`; existing main history advanced through `c1b8472720c0a273bb653736e512d1b423d05efa` before returning to an empty tree. This task did not modify or move `main`.
- Preserve the last complete GitHub source snapshot at `4fb229efa31144272f51c03135b5de3475507421` (v0.1.625) as rollback/recovery source.
- The recovered v0.1.628 Library archive contains 135 source files. Its ZIP and checksum sidecar agree at SHA-256 `1e4297373c0581fa62acb50f531bdd6de824297e12597b0da8439a69c0ee8fb3`. It is a local source candidate, not a pushed, merged or deployed release.
- The historical REVIVAL audit expected a different digest. The independently verified ZIP and sidecar digest above is authoritative for the Library archive.
- PR #56 is the sole active rebuild review. Its current base ref is `main` (the PR API base SHA is `3855c3527db6b5ea1d71f32cba907b728f1c86a5`) and its current head is the synchronized rebuild branch. Keep it open and unmerged until all applicable acceptance gates pass.
- No production merge/deployment, Pages configuration change, DNS/Cloudflare change, cache purge, visitor storage access or real visitor-data operation is part of this checkpoint.

## 2. Latest exact-head acceptance

The latest application source head is
`22a0a42c3ab000c09beebb376662fc95b2b89250`.

- Push workflow [49053734711](https://github.com/stelioswinters/curioid/actions/runs/49053734711)
  and PR workflow
  [49053738048](https://github.com/stelioswinters/curioid/actions/runs/49053738048)
  are running on this exact source head. Full exact-head acceptance is
  PENDING. Do not mark the current source CI-verified until both workflows pass.
- The previous exact-head Food Foundry workflows failed in Chromium because
  the test attempted to reuse an Expedition action button while the app was
  saving and rebuilding the action panel. Commit
  `22a0a42c3ab000c09beebb376662fc95b2b89250` updates the browser verifier to
  wait for the experience root to leave its busy state and reacquire each
  control. Product behavior and progression assertions remain intact.
- The shared save lifecycle fix refreshes the UI after the owner-scoped save
  clears its busy state, preventing valid actions from remaining disabled.
- Food Foundry ingredient/recipe graph and migration contracts passed on
  earlier source head
  `3b8ade7e814a53a8e2bf67321f25d7e10aca06aa`. That focused result does not
  imply full exact-head application acceptance.
- Earlier Field Notes browser-harness corrections remain in the active branch.
  They wait for the real installed state, seed only the top-level test page
  and handle a requested-module route when Field Notes is already mounted.
- KINETA's scoped 47-step acceptance remains verified on its earlier source
  head `7fe558b00207b2f904ecfd19580855cb60663807`, workflows
  [49021755349](https://github.com/stelioswinters/curioid/actions/runs/49021755349)
  and
  [49021760089](https://github.com/stelioswinters/curioid/actions/runs/49021760089).
  This is evidence for the KINETA batch only.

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

### Food Foundry / Nourish 2.1: implemented, exact-head CI pending

- Canonical ID remains `food-alchemy`; the original route remains available.
  The catalogue does not switch to the new preview until parity is accepted.
- Migration reads the exact legacy v2/v1 Cookbook and theme/layout inputs
  without deleting or rewriting their source bytes.
- The 2.1 preview includes Discovery Lab, Pantry, 141 ingredients, 259
  authored recipe pairs, custom ingredients, Kitchen Market and an independent
  deterministic six-service Expedition. Expedition rewards are added to the
  permanent Cookbook through a separate idempotent ledger.
- Recipe Library and recoverable Trash support dependent-discovery removal
  and restoration of saved items, pair links and Journal history.
- Kitchen Journal, persistent Shopping List and a standalone cooking timer
  are implemented. The timer does not affect Market or Expedition progression.
- Browser acceptance now covers read-only migration, local storage
  preservation, discovery, Trash restoration, Shopping List completion and
  editing, timer controls, separate Expedition saves and phone width.
- Prior exact-head CI exposed a stale disabled Expedition button after
  save. The shared save lifecycle fix is included in source head
  `d25aeac1c614eb6eb740f77d2e344a00566c4a7b`. The latest test-harness
  synchronization is `22a0a42c3ab000c09beebb376662fc95b2b89250`; its exact-head
  push and PR workflows are pending.
- Remaining feature parity: desktop workspace and icon placement,
  Settings/theme and Help, remaining recipe search/detail, full backup/import
  parity and human balance/enjoyment review.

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
  state. Threshold focused checks passed in the full pipeline on earlier
  source head `3b8ade7e814a53a8e2bf67321f25d7e10aca06aa`. Full exact-head
  CI on `22a0a42c3ab000c09beebb376662fc95b2b89250` remains pending.

## 5. Next implementation queue

1. **Finish exact-head acceptance for application source**
   `22a0a42c3ab000c09beebb376662fc95b2b89250`. Push and PR workflows
   `49053734711` and `49053738048` are pending. If both pass, record the
   current implementation as CI-verified. If a failure remains, fix its root
   cause in one bounded batch and require fresh exact-head runs.
2. **Continue Food Foundry / Nourish 2.1 parity.** Implemented: read-only
   legacy save migration, Discovery Lab, 141 ingredients, 259 authored pairs,
   custom ingredients, Kitchen Market, separate six-service Expedition,
   permanent idempotent rewards, Recipe Library, recoverable Trash, Kitchen
   Journal, persistent Shopping List and independent timer. Remaining:
   original desktop workspace and icon placement, Settings/theme, Help,
   remaining recipe search/detail and full backup/import parity. Keep the
   established edition as fallback until feature and data parity is accepted.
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


## User-directed quality revamp and Aura retirement, 13 December 2026

- The broad CURIOID 2.1 experience transfer was paused by the user for this quality batch. Continue from this batch before resuming the broad transfer.
- Moth Census now has clearer first-use guidance, end-of-round feedback, accuracy, a best-score readout, and keyboard aiming/counting. Existing local best-score key remains unchanged.
- Contact Sheet now appends multiple batches up to 36 images, allows individual removal, supports clearing the sheet, and reports processing/skipped-file status. Processing remains local.
- Idea Tumbler now persists its first-prototype step, includes it in copied seeds, supports loading/removing saved seeds, and exports the saved seed collection as JSON. Existing storage key and older saved records remain compatible.
- VANTA DECK is now focused on browser/device diagnostics and display/input checks. The unrelated personal check-in and duplicate text/JSON/developer utilities were removed from its UI and event handlers.
- Aura Workbench was retired from the operating-system experience bundle, internal navigation, assistant routing, adapter publishing, desktop hosting, OS/world registries, catalogue registry, presentation roles, and Aura-only styles. Its dedicated storage transaction helpers and app-owned internal workspaces (including PersonaVault, CritiqueDaemon, Release Office, Creator Workbench, and its local inbox) were removed from the active app.
- Old Aura-prefixed local-storage keys remain in the general backup/recovery allowlist only. They are not read by an active app and no visitor browser storage was accessed or deleted.
- These source changes remain on the existing rebuild branch and PR #56. No merge, production deployment, hosting, DNS, or visitor-data changes were made.
- CI, syntax, browser interaction, visual and device acceptance for this quality batch remain pending until the exact updated branch head is tested.
