# CURIOID operating-system and app dependency inventory

**Inspected:** 10 December 2026 (Europe/Athens)  
**Repository:** `stelioswinters/curioid`  
**Candidate branch:** `fix/echonoise-healthcheck-source-audit-20261210` (draft PR #55)  
**Candidate source commit:** `a3e4afd95ccf1df81f9f2c327bb2f5d575efe901`  
**Production main:** `d20f7305972ff26100b237c70293bf4bafee7a42` (`v0.1.621`)  
**Candidate release identity:** `v0.1.622`

This is a source-derived migration map, not the desired final product. The adjacent `operating-systems-inventory.json` is the machine-readable source. The Node regression suite compares its route, alias, backup, storage, adapter and loader declarations to source so later migrations cannot silently drop a data owner or compatibility contract.

## Current structure

There are **seven registered IDs** in the shared `operating-systems` category module:

| Stable ID | Current experience | Roadmap direction |
|---|---|---|
| `dead-interface` | Doors98 OS | Keep as the only dedicated retro-computer OS |
| `food-alchemy` | Food Foundry | Focused home and seeded Expedition; retain ID and saves |
| `echonoise-os` | Echonoise Studio | Standalone music and audio studio |
| `umbra-os` | UMBRA | Make UMBRA Studio |
| `aura-synthesis` | Aura | Rehome features individually; retire the duplicate OS shell |
| `aether-os` | Aether | Keep as standalone knowledge workspace |
| `hypnograft` | HYPNOGRAFT host | Keep as standalone specialist studio |

**Sandbox OS** is an additional room in the runtime category list, but it is a Doors98-hosted desktop builder, not one of the seven separately registered OS category modules. Keep this distinction when counting and moving apps.

## Loading architecture

- The shared operating-systems category is `projects-category-operating-systems.js`, **1,677,598 bytes** in the v0.1.622 candidate after the Echonoise extraction and Studio-shell cleanup (exact candidate hash/SRI are machine-recorded in the JSON).
- It retains Doors98, Aura, shared helper contracts and the HYPNOGRAFT host. Food Foundry, its Expedition engine, Aether, UMBRA and Echonoise are independent integrity-checked lazy modules.
- Food Foundry binder: `projects-os-food-foundry.js`; Expedition engine: `projects-os-food-foundry-expedition-engine.js`.
- Aether binder: `projects-os-aether.js`.
- UMBRA binder: `projects-os-umbra.js`; its markup/editor code is loaded only when the stable `umbra-os` route opens.
- Echonoise binder: `projects-os-echonoise.js`; the five-voice sequencer, Piano Roll, arrangement, vocal tools, Lexicon Lab, voicebank manager, Songbook and Music Arcade are loaded only when the stable `echonoise-os` route opens. Its Start control owns the only click listener that toggles the menu; the parent capture router deliberately does not toggle it. Studio action buttons use a separate bubble-phase dispatcher. All listeners are removed on disposal. The lexicon itself remains a separate optional lazy resource.
- Echonoise pronunciation resources are separately represented by `vocal-lexicon.js` and `vocal-lexicon-data.json`; keep them optional.
- HYPNOGRAFT is hosted through `hypnograft/index.html`, with its own project map and nested worker/assets.

The JSON records the current category and binder hash/SRI values. The root service worker pins those assets too. Recompute every affected loader, preload/SRI and worker digest after moving a published asset.

## Compatibility contracts

Keep all seven project IDs, the hosted `sandbox-os` route, the 15 workspace-mode aliases recorded in JSON, and the legacy room alias `dreamforger` → `hypnograft`. These IDs are active contracts for direct links, saved sessions, search, recommendations and workspace routing.

## Storage and recovery

The full-system browser backup currently uses `curioid-local-system-backup` version 2, coordinated by Web Locks and using SHA-256-verified binary chunks. Its exact database/store allowlist, legacy localStorage keys and exclusions are machine-checked in the JSON file.

Important safeguards:

- The system backup captures all origin localStorage keys prefixed `curioid-`, plus `aether-os-workspace-index-v1` and the explicit legacy non-prefixed keys.
- `curioid-downloads-connection-v1` is excluded because it holds a browser-bound Downloads directory handle and permission.
- Doors98 folder handles and its transient restore journal are non-portable. An active restore journal blocks full backup export; imported backups cannot replay it.
- `curioid.doors98.curioapp-trusted-publishers.v1` is excluded so publisher trust cannot silently transfer between browser profiles.
- `curioid-system-restore-journal-v1` remains outside the portable backup keyspace.
- The Kernel allowlist includes artifacts, permissions, local records, host-operation idempotency and local-data transfer recovery stores. Keep their required indexes with them.

Examples of app-owned data:
- Doors98: `Doors98_C_Memory` plus `curioid-doors98-*`.
- Food Foundry: `curioid-food-foundry-v2`, legacy `curioid-food-foundry-v1`, theme and layout keys.
- Echonoise: state, songbook, lexicon studies, choir/arcade records and an origin-wide write lock.
- UMBRA: `curioid-umbra-studio-v1` documents plus appearance/arcade preferences.
- Aether: `aether-os-local-v1` workspaces/assets, local fallback index and OPFS attachments.
- HYPNOGRAFT: current `hypnograft.workspace` and legacy `dreamforger.workspace`, plus both generations' archive/studio/career/shell preferences.
- Sandbox: user-world packages, studio drafts, desktop files and desktop appearance/session settings.

The examples are useful keys, not a complete list of every user-created record. Prefix-based backup capture is deliberate. Do not remove keys because they are not yet listed individually.

## Kernel/Exchange adapters

The current adapters export Doors98 keys, Food Foundry collections, Echonoise sessions/songbooks/lyric studies/sound palettes, UMBRA projects/palettes, Aether knowledge collections and Aura creative outputs/release dossiers. The exact owner and export types are recorded in the JSON. Keep those contracts when moving UI code; imported artifacts remain data, never executable code.

## Migration order

1. Preserve the verified Doors98 native overlay, desktop sizing, Bella positioning and browser interaction fix.
2. Build the Food Foundry vertical slice next. Preserve `food-alchemy`, v2/legacy v1 data, theme/layout preferences, Kernel adapter and exports. The current visible markup still says Nourish OS; changing that is product work, not a data migration.
3. UMBRA and Echonoise are independent integrity-checked lazy chunks. The Echonoise pronunciation lexicon remains optional and separately lazy-loaded. Verify the single-owner Start control and bubble-phase action routing in Chromium, then replace Echonoise’s remaining desktop/taskbar presentation with a compact focused Studio Navigator while retaining all existing workflows.
4. Rehome Aura components one at a time; do not port the entire shell.
5. Keep HYPNOGRAFT standalone and preserve both workspace database generations.
6. Keep Sandbox as a Doors98-hosted desktop builder.

Before changing any data schema, test old saves, legacy migration, native export/import, full-system backup/restore, reload/resume, interrupted recovery and cross-tab conflict handling. An empty-browser test is not evidence that existing visitor data survives.

**Current roadmap checkpoint:** Doors98 restoration, Food Foundry's focused home/Expedition vertical slice, UMBRA's lazy extraction and Echonoise's standalone lazy module are implemented on the integration branch. Chromium has confirmed that the Doors98 Start-menu footer becomes reachable and its shutdown control is genuinely hit-testable after scrolling the menu. Echonoise's two startup blockers are now fixed: `ARCADE_STATS_KEY` is initialized before its storage listener, and the standalone module now owns a text-only `createEchonoiseTextElement` helper instead of calling the shared category's private `createDoorsTextElement`; all 70 call sites use the local helper. A regression test asserts that the standalone binder no longer relies on the shared helper and writes UI copy through `textContent`. The module, category, runtime, homepage and offline-worker integrity chain and the machine-readable inventory have been synchronized to the exact current bytes. The next exact-head Actions run must confirm the complete static checks, Chromium Vocal Synth/Piano Roll workflows, studio teardown and offline reload. Production `main` and the custom domain remain unchanged/unverified. **Historical next task (superseded):** replace Echonoise's legacy desktop/taskbar/start presentation. This is now implemented in v0.1.622; after exact-head acceptance, continue AURA destination-by-destination rehoming.


---

## Current exact candidate checkpoint — v0.1.622 (10 December 2026)

- The current combined source candidate is `v0.1.622` on `fix/echonoise-healthcheck-source-audit-20261210`, in draft PR [#55](https://github.com/stelioswinters/curioid/pull/55). Production `main` remains v0.1.621 at `d20f7305972ff26100b237c70293bf4bafee7a42`; no merge or production deployment has occurred.
- Candidate includes Doors98 native overlay/hit-testing recovery; Food Foundry Discovery Lab and seeded six-service Expedition; independent lazy UMBRA, Aether and Echonoise binders; and the focused Echonoise Studio Navigator/window dock. Existing project IDs, local save namespaces, Kernel/Exchange adapters and optional lexicon loading are retained.
- Exact-head verification passed on `ca44d6b853479c18dc29beaa36b708f323c23e63`: push run [#48524222184](https://github.com/stelioswinters/curioid/actions/runs/48524222184) and PR run [#48524231661](https://github.com/stelioswinters/curioid/actions/runs/48524231661) both succeeded; 81/81 Node cases, 669/669 static checks, Chromium 61 routes/15 aliases, offline reload across seven categories, and Health Check 172 passed/0 failures/12 warnings.
- Next product migration is AURA's destination-by-destination rehoming. ChromaForge is the first candidate; keep `aura-synthesis-palettes-v1` and its Kernel/Exchange export compatibility until a verified migration exists. Other AURA features still lack confirmed destinations.
- Production custom-domain delivery/headers/cache, physical devices, human accessibility, two-device DUO and human balance tests remain open. This inventory does not declare the master roadmap complete.
