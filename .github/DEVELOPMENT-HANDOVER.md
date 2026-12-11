# CURIOID 2.0 development handover

**Updated:** 11 December 2026  
**Repository:** https://github.com/stelioswinters/curioid  
**Active branch:** `rebuild/curioid-2.0-foundation`  
**Active PR:** https://github.com/stelioswinters/curioid/pull/56  
**Production:** untouched by this handover and the rebuild work.

## Verified baseline before this batch

- Prior exact-head PR workflow `48812091636` passed on `778c01adca131cd84fa19c754cd3bb3c75a45433`.
- That workflow verified the 2.0 registry, app host, storage contracts, strict homepage type-check, Astro build, actual combined static assembly and declared legacy routes, THROAT browser audio/recording/WAV, same-path service-worker transition, IndexedDB/OPFS backup and restore, and four-viewport screenshots.
- Combined static release artifact from that run: `16537663207`, SHA-256 `8c742a814bb1544cec0c449ff5912e9c65a16965255e53673508b84d10c332f2`.
- The source ZIP is not a production deployment. PR #56 remains open and unmerged, and owner-side hosting response, pixel-level visual acceptance, physical-device, accessibility, and performance gates remain outstanding.
- The 49 primary experiences and 15 nested workspace modes remain in the canonical registry. They are not all migrated merely because their routes are preserved in the combined static release.

## New first app migration pilot

One-Button Ritual is being moved from the legacy category bundle into a first-party 2.0 page and module.

- Route: `/curioid/apps/one-button-ritual/`.
- Catalogue entry: same stable ID `one-button-ritual`, direct 2.0 pilot link, original edition fallback retained.
- Rules: source-derived 50-round timing game, accelerating pointer and target, tighter timing tolerance and dual-lock from round 25.
- Lifecycle: mounted through `ExperienceHost`, with pause, resume, save and cleanup.
- Storage owner: `one-button-ritual`, namespace `one-button-ritual/records`, schema 1.
- Legacy input: exact key `curioid-ritual-best-chain-v4`, read-only through the legacy allowlist. The old key is not changed. New best-chain writes go to 2.0 IndexedDB and are protected by a Web Lock.
- Tests: rules contract and a Chromium browser path for launch, migration, a real timing hit, IndexedDB persistence, reload and homepage routing have been added to the standard CI workflow.

## Latest accepted exact-head migration state

**Accepted code commit:** `bf2d5f74b0da409e1ce512718b244b142bcfc982`  
**Exact-head workflow:** [48829292101](https://github.com/stelioswinters/curioid/actions/runs/48829292101), all 22 steps passed.  
**PR #56:** open, mergeable, unmerged. At acceptance it was 123 commits ahead of `main`, zero behind.  
**Production:** untouched.

The exact-head workflow passed:
- registry and storage ownership/backup contracts;
- TypeScript/Astro check and static build;
- combined release assembly and legacy route checks;
- Chromium installation;
- THROAT audio, pronunciation, recording and WAV browser suite;
- One-Button Ritual migration/save/reload browser suite;
- Doors98 and hosted Sandbox lifecycle/storage/isolation browser suite;
- service-worker same-path/offline transition;
- IndexedDB, OPFS, restore and browser-restart paths;
- four responsive comparison captures and both artifact uploads.

Latest exact-head artifacts:
- Combined static release: ID `16545648723`, 8,017,052 bytes, SHA-256 `1d686fb70c040e8d32613588d37d7d69cbdfaf971888f35fb6e82cdbfb7fbc58`.
- Responsive visual comparison: ID `16545094110`, 8,492,146 bytes, SHA-256 `df649186a18164b2a26741e48e0abba5a5d392022ef18bf6a95c511527c58c50`.

### Accepted Doors98 and Sandbox pilot scope

- Doors98 stable ID `dead-interface` now has a standalone 2.0 route at `/curioid/apps/doors98/`.
- Sandbox stable ID `sandbox-os` resolves to `/curioid/apps/doors98/?workspace=sandbox-os`; it mounts as an explicitly parented child in Doors98. No second desktop shell is created.
- The shared manifest/app host now validates hosted parent identity.
- Doors98 desktop preferences use owner `dead-interface`, namespace `dead-interface/desktop`. Sandbox documents use owner `sandbox-os`, namespace `sandbox-os/workspaces`.
- Sandbox supports HTML/CSS editing, a no-script opaque-origin preview, local save/reopen, import and export.
- Synthetic Chromium tests verify separate IndexedDB owners, reload, minimize/restore, close/reopen, the homepage route and that legacy databases are not created.
- The existing legacy databases and visitor data remain untouched. This is the first accepted host/workspace slice, not a complete migration of the legacy desktop, its full program library, Rooms/Keys, Downloads/file handles, JavaScript IDE/worker tooling or v86 virtual PC.
- The browser failure from the first test attempt was a test-harness issue: a synthetic localStorage seed was being injected into all frames. The final test seeds only the top-level test page; the opaque Sandbox iframe remains without storage access. The corrected test and all subsequent workflow steps passed.

### Release and visual gates still outstanding

Four-viewport screenshot automation is not human visual sign-off. Real devices, accessibility, performance/memory, owner-side hosting response/headers, rollback and explicit cutover approval remain outstanding. The combined artifact is not a public release. PR #56 remains open/unmerged and production remains untouched.

## State distinctions

Implemented code and CI tests are not the same as a passed browser run. A passed CI run is not human, physical-device or accessibility acceptance. The combined static artifact is not a public release. The PR remains unmerged and the production site remains unmodified.


## Second migration batch: Doors98 and hosted Sandbox

- Implemented 2.0 route `/curioid/apps/doors98/` for the single Doors98 desktop host.
- `sandbox-os` now routes to the hosted view through `?workspace=sandbox-os`, never to a separate desktop shell.
- Added hosted-parent identity to `ExperienceManifest` and host validation.
- Desktop settings and Sandbox documents use distinct owners/namespaces: `dead-interface/desktop` and `sandbox-os/workspaces`.
- Added the static HTML/CSS builder with opaque-origin, no-script/no-network preview; local 2.0 save/reopen, import and export.
- Added separate Vite bundle build, service-worker precache and rules/Chromium acceptance scripts.
- Legacy databases and existing desktop/file handles remain untouched and are not opened automatically.
- This is a focused first slice. Full Doors98 legacy program parity, room/key system, Downloads/file handles and v86 Virtual PC remain pending.## Next actions

1. Continue with Umbra / image studio as the next distinct standalone app-family pilot. Reconcile its recovered source and asset loading before routing catalogue traffic to it.
2. Keep Doors98 and Sandbox as one desktop plus hosted child. Migrate remaining Rooms/Keys, programs, Downloads integration and v86 in capability-sized slices, retaining legacy fallback until each feature has parity.
3. Continue Echonoise plus THROAT, story archive, DUO network/game-state and Espen Pro high-load video editor one family at a time.
4. Add exhaustive browser route and feature parity, real-device and visual review, accessibility, performance/memory, offline/update, backup/restore and owner-side hosting checks.
5. Produce the deployable source ZIP and checksum only from an exact accepted code commit. Keep production and rollback source intact until all release gates and explicit cutover approval are satisfied.

## State distinctions

Implemented code and CI tests are not the same as a passed browser run. A passed CI run is not human, physical-device or accessibility acceptance. The combined static artifact is not a public release. The PR remains unmerged and the production site remains unmodified.


## Second migration batch: Doors98 and hosted Sandbox

- Implemented 2.0 route `/curioid/apps/doors98/` for the single Doors98 desktop host.
- `sandbox-os` now routes to the hosted view through `?workspace=sandbox-os`, never to a separate desktop shell.
- Added hosted-parent identity to `ExperienceManifest` and host validation.
- Desktop settings and Sandbox documents use distinct owners/namespaces: `dead-interface/desktop` and `sandbox-os/workspaces`.
- Added the static HTML/CSS builder with opaque-origin, no-script/no-network preview; local 2.0 save/reopen, import and export.
- Added separate Vite bundle build, service-worker precache and rules/Chromium acceptance scripts.
- Legacy databases and existing desktop/file handles remain untouched and are not opened automatically.
- This is a focused first slice. Full Doors98 legacy program parity, room/key system, Downloads/file handles and v86 Virtual PC remain pending.
