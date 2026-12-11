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

- Route: `/curioid/apps/one-button-ritual.html`.
- Catalogue entry: same stable ID `one-button-ritual`, direct 2.0 pilot link, original edition fallback retained.
- Rules: source-derived 50-round timing game, accelerating pointer and target, tighter timing tolerance and dual-lock from round 25.
- Lifecycle: mounted through `ExperienceHost`, with pause, resume, save and cleanup.
- Storage owner: `one-button-ritual`, namespace `one-button-ritual/records`, schema 1.
- Legacy input: exact key `curioid-ritual-best-chain-v4`, read-only through the legacy allowlist. The old key is not changed. New best-chain writes go to 2.0 IndexedDB and are protected by a Web Lock.
- Tests: rules contract and a Chromium browser path for launch, migration, a real timing hit, IndexedDB persistence, reload and homepage routing have been added to the standard CI workflow.

## Current execution status

- Branch head at handover authoring: the new pilot implementation and CI tests have been pushed as sequential commits. Fetch PR #56 for the exact latest head before further changes.
- The pilot's exact-head Actions workflow is expected to validate the new code. Do not mark the pilot accepted until the browser and full existing workflow pass on the final head.
- Do not merge PR #56 or replace the live website during the pilot.
- Do not migrate real user profiles or clear browser storage.

## Next actions

1. Complete or repair the pilot's exact-head CI and real-browser checks, then record the exact passing commit.
2. Repeat this app contract with Doors98/Sandbox as the next distinct pilot, preserving the existing desktop workspace and ownership boundaries.
3. Continue one app family at a time: canvas/image studio, Echonoise plus THROAT, story archive, DUO network/game-state pilot, and Espen Pro high-load media editor.
4. Add exhaustive real-browser route and feature parity, then accessibility, performance, offline, storage recovery, device, preview and owner-side hosting acceptance.
5. Produce the deployable source ZIP and checksum only from an exact accepted commit. Keep production and rollback source intact until all release gates are satisfied.

## State distinctions

Implemented code and CI tests are not the same as a passed browser run. A passed CI run is not human, physical-device or accessibility acceptance. The combined static artifact is not a public release. The PR remains unmerged and the production site remains unmodified.
