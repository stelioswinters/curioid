# App inventory ownership

`src/data/experiences/*.json` is the canonical primary catalogue for the 2.0 shell. `src/data/workspace-modes.json` is the canonical nested-mode registry. `src/data/categories.json` defines the six discovery categories.

The inventory is generated from the recovered v0.1.628 runtime and records every original stable ID, new primary category, special legacy document path, cross-list metadata and nested parent. The active source reconciliation records 48 retained original experiences plus seven uploaded standalone games, for 55 primary experiences, alongside 15 nested workspace modes. Retired IDs remain preserved separately for provenance and are not active catalogue entries.

Do not rename an ID, change an old route, duplicate an experience or remove a nested mode without reviewing route compatibility, storage ownership and the source application. Category placement is discovery metadata only. Primary apps are counted once. Nested modes are counted separately.


Threshold is the sixth user-uploaded standalone game. Its stable ID is `threshold`, its primary category is Games, and its standalone 2.1 route is `/curioid/apps/threshold/`. The uploaded v3 source is preserved at `src/experiences/threshold-original.html`; its integrated app uses the Threshold-owned `threshold/workspace` profile and does not read or overwrite unrelated local data.


## Contact Sheet 2.1 migration

Contact Sheet now launches at `/curioid/apps/contact-sheet/` with the stable ID `contact-sheet`. Its local multi-batch workflow, 36-image cap, individual removal, layout controls and PNG export are preserved. No original file is modified or uploaded, and no persistent image storage is introduced. Its original route remains a compatibility fallback.


## Pale Canopy 2.1 migration

Pale Canopy is the seventh user-uploaded standalone game. Its stable ID is `pale-canopy`, its primary category is Games, its presentation role is standalone, and its route is `/curioid/apps/pale-canopy/`. The standalone engine is packaged at `public/games/pale-canopy.html` and runs inside the shared GameFrame without loading the legacy CURIOID runtime.

The original `pale_canopy_save_v10` key remains the save owner. The migration preserves progress and adds fail-closed corrupt-save recovery, pre-import and pre-reset backups, recovery export, and cross-tab conflict protection. Touch pan/pinch, keyboard harvesting, accessible skill-tree controls, hidden-tab pause, audio cleanup, capped mobile pixel ratio, bounded frame rate and reduced-motion pacing are included.

Exact-head push and pull-request workflows passed 61/61 steps on application source `a5cbc3c313069171df4381ef07c0c688ea5e2682`. Dedicated Chromium acceptance covers route/packaged asset, harvesting and persistence, import/export/reset backups, corrupt-save recovery, keyboard interactions, phone portrait/landscape and reduced-motion behavior. Human visual and physical-device review remain separate release gates.
