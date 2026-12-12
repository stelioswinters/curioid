# CURIOID 2.0 Development Handover

**Checkpoint:** 12 December 2026, Europe/Athens  
**Repository:** `stelioswinters/curioid`  
**Active branch:** `rebuild/curioid-2.0-foundation`  
**Active PR:** [#56](https://github.com/stelioswinters/curioid/pull/56), open and unmerged  
**Latest application and browser-test commit:** `57b9bba71e335e8aa61858f02a4ad9900e85bf25`

This file is the only active implementation checkpoint. Historical test diaries and superseded queue entries have been removed from the active handover. Exact source history remains in Git.

## 1. Repository and release boundary

- `main` is currently the empty-tree commit `3855c3527db6b5ea1d71f32cba907b728f1c86a5`. Do not merge the rebuild into this empty tree.
- Preserve the last complete GitHub source snapshot at `4fb229efa31144272f51c03135b5de3475507421` (v0.1.625) as rollback/recovery source.
- The recovered v0.1.628 Library archive contains 135 source files. Its ZIP and sidecar agree at SHA-256 `1e4297373c0581fa62acb50f531bdd6de824297e12597b0da8439a69c0ee8fb3`. It is a local source candidate, not a pushed, merged or deployed release.
- The earlier REVIVAL audit lists a conflicting expected digest. The verified archive and matching sidecar digest above are authoritative for that Library file.
- PR #56 is the sole active rebuild review. Keep it open and unmerged until all applicable acceptance gates pass.
- No production merge/deployment, Pages configuration change, DNS/Cloudflare change, cache purge, visitor storage access or real visitor-data operation is part of this checkpoint.

## 2. Current exact-head acceptance

Both workflows completed all **45 steps successfully** for application and browser-test commit `57b9bba71e335e8aa61858f02a4ad9900e85bf25`:

- Push workflow: [49015183166](https://github.com/stelioswinters/curioid/actions/runs/49015183166)
- Pull-request workflow: [49015185864](https://github.com/stelioswinters/curioid/actions/runs/49015185864)

The full workflow passed strict type and Astro checks, static build, registry and route contracts, app-host lifecycle, story and Field Notes suites, DUO peer-network/session checks, storage and restore, all configured app browser suites, imported games, Espen Pro editor flows, responsive captures and preview artifact uploads.

Dream Index passed its dedicated source/storage and Chromium browser acceptance on the same exact code commit. The newly added browser case also passed for a malformed v2 fallback behind a valid but empty v3 notebook.

Temporary preview artifacts, not production release files:

| Workflow | Artifact | Size | SHA-256 |
|---|---:|---:|---|
| Push | Combined release `16634143153` | 8,443,714 bytes | `6d873aa346e7e31c088630142d8fc8862a082cdfccba7a3d93c9de677362ccf7` |
| Push | Visual comparison `16633874027` | 4,636,791 bytes | `abcec6fb4300b1b1a1cf905bebbdd7a0485525ebddc36acbcf42bbd3f9415a13` |
| PR | Combined release `16633904643` | 8,443,714 bytes | `d1815ac25f368f0601df50a325037e3cf2fe32fe572926c26b25f43b20601fb2` |
| PR | Visual comparison `16634521934` | 4,636,481 bytes | `605814dd959e8e849c6d0e90e5338956ed1040a5bd00777b69f11d317e339af9` |

These Actions artifacts are temporary and expire on 13 December 2026. They are not the final full-source GitHub ZIP and are not a public deployment. Responsive screenshot capture is not human visual sign-off.

## 3. Implemented foundation

- Astro/Vite static shell configured for `/curioid/`.
- Homepage preserves CURIOID's near-black/acid-lime identity and familiar discovery flow.
- Four-card featured groups advance by a group on desktop, with responsive tablet and phone layouts and no autoplay.
- Canonical registry has six discovery categories, 54 primary experiences and 15 nested studio modes, plus stable IDs, aliases, parent relationships and cross-lists.
- Typed app manifests and lifecycle host cover ownership checks, duplicate-mount prevention, pause/resume/save, abort handling, cleanup and failed-mount recovery.
- IndexedDB and OPFS storage foundations, revision-protected app writes, content-addressed asset storage, versioned backup/restore and synthetic recovery tests are implemented.
- Same-path service-worker transition and offline-preservation coverage is implemented.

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
- Dream Index: all 28 locations, map and details, fragments, atmosphere controls, locally generated room tone, owner-scoped notebook storage, v3/v2 read-only legacy migration, compare-and-put saves, raw-record recovery export and fail-closed malformed-record handling.
- DUO Online automated session pilot: invitation, ordered 1v1 moves, snapshot recovery and reconnect. Physical-device acceptance remains open.
- Espen Pro project/storage foundation and substantial editor functionality: legacy project v3/v4 compatibility, local media attachment/relink, video import/timeline editing, keyframes/effects, audio controls, captions, snapping, undo/redo and WebM/WAV/SRT/PNG export. Full legacy parity and physical hardware acceptance remain open. Keep original `espen-pro.html` as the fallback and leave its registry `v2Path` unset until acceptance.

These scopes represent accepted features, not a claim that every app is completely migrated.

## 5. Next implementation queue

1. **Face Machine** is the next migration target. Audit its actual source and owner data before implementation. Preserve seeded deterministic face generation, moods, anatomy, eye and mouth options, individual eye motion, the feature sculptor, undo/redo, specimen drawer, settings, PNG export and recovery controls. Legacy records use `curioid-face-specimens-v2` and `curioid-face-settings-v1`. Treat both as read-only migration inputs, use synthetic browser fixtures, fail closed on corrupt data, and retain the original route as fallback.
2. **KINETA // HYPERION** follows. Audit its creature/physics mechanics, local record, assets and route before choosing the migration scope.
3. Continue the remaining portfolio migration and route/feature parity across all 54 primary experiences and 15 nested modes. Select each batch using actual source complexity and dependencies.
4. Complete product-level human acceptance for Food Foundry, Spark Palace and DUO. Food Foundry's open-ended Discovery Lab and deterministic roguelite Expedition must be human-reviewed. Spark Palace's retention/currency loop should stay clear and low-maintenance. DUO needs full catalogue consistency and real online testing.
5. Add one reusable, source-derived project health report for branch identity, registry/route parity, missing assets, stale SRI, worker/release manifest alignment, em-dash policy, build output integrity and migration coverage. Reuse existing checks rather than creating duplicate suites.

## 6. Open human and release gates

Human and physical-device acceptance:
- DUO Online invitation, live 1v1, reconnect and adverse-network recovery on two physically separate devices.
- Espen Pro screen/webcam permission, real hardware capture and device lifecycle tests. Chromium mocks do not prove physical-browser permission acceptance.
- Human visual review of the protected homepage and migrated experiences at desktop, laptop, tablet and phone sizes.
- Keyboard, screen-reader, zoom, contrast, reduced-motion and real touch review.
- Human playtesting/balance review for DUO, Spark Palace and Food Foundry.

Platform and release acceptance:
- Exhaustive route, historical alias, stable ID, save, owner, import/export and feature parity.
- Real-device performance and memory profiling, resource cleanup and low-end behavior.
- Documented offline scope and safe service-worker updates across open tabs.
- Backup/restore with populated synthetic records, malformed archives, interruption and restart.
- Security review for CSP, imported files, SRI and extension capabilities.
- Owner-side hosting, custom-domain, path, cache, headers and live delivery verification.
- Full-source ZIP plus SHA-256 generated from the exact accepted commit.
- Verified rollback before authorized merge and production cutover.

Do not change production hosting, DNS, Pages settings, Cloudflare, caches or visitor data until the applicable gates pass and explicit production authorization is present.

## 7. Execution policy

- Begin with this handover and the highest-priority unfinished item.
- Do not reopen accepted work because a new conversation starts.
- Prefer one coherent implementation batch over repeated micro-edits.
- Run focused checks for changed areas during development, then the required full workflow once on the final exact batch head.
- When a workflow fails, use the actual failing log, fix the root cause once and rerun the failed job first. Require fresh exact-head acceptance after source changes.
- Do not repeat unchanged successful checks, weaken assertions or hide failures.
- Keep implemented, CI-verified, human-tested, physical-device-tested, merged, preview-deployed and production-deployed states distinct.
- Preserve IDs, routes, saves, data, source history and rollback references. Never access or rewrite real visitor data as part of automated acceptance.
- Before stopping, update this handover and the Library roadmap with the exact current commit, completed work, evidence, blockers and one next action. Do not create another status diary.

## 8. Current next action

Start the Face Machine source audit and 2.0 migration. Keep the original Face Machine route and storage records safe until owner-scoped migration, browser recovery and feature parity are accepted.
