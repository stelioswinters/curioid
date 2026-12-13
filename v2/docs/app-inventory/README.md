# App inventory ownership

`src/data/experiences/*.json` is the canonical primary catalogue for the 2.0 shell. `src/data/workspace-modes.json` is the canonical nested-mode registry. `src/data/categories.json` defines the six discovery categories.

The inventory is generated from the recovered v0.1.628 runtime and records every original stable ID, new primary category, special legacy document path, cross-list metadata and nested parent. The source reconciliation JSON records original legacy category membership and the complete 49 original + 6 uploaded game + 15 nested-mode identity list.

Do not rename an ID, change an old route, duplicate an experience or remove a nested mode without reviewing route compatibility, storage ownership and the source application. Category placement is discovery metadata only. Primary apps are counted once. Nested modes are counted separately.


Threshold is the sixth user-uploaded standalone game. Its stable ID is `threshold`, its primary category is Games, and its standalone 2.1 route is `/curioid/apps/threshold/`. The uploaded v3 source is preserved at `src/experiences/threshold-original.html`; its integrated app uses the Threshold-owned `threshold/workspace` profile and does not read or overwrite unrelated local data.


## Contact Sheet 2.1 migration

Contact Sheet now launches at `/curioid/apps/contact-sheet/` with the stable ID `contact-sheet`. Its local multi-batch workflow, 36-image cap, individual removal, layout controls and PNG export are preserved. No original file is modified or uploaded, and no persistent image storage is introduced. Its original route remains a compatibility fallback.
