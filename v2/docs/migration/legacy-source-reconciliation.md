# Legacy source reconciliation

**Checkpoint:** 11 December 2026  
**Repository:** `stelioswinters/curioid`  
**Active rebuild:** `rebuild/curioid-2.0-foundation`

## Verified recovery

The Library contains `CURIOID-v0.1.628-FINAL-GITHUB-SOURCE.zip` and a matching `.sha256` sidecar. The archive SHA-256 was recomputed from the materialized bytes and matches the sidecar:

`1e4297373c0581fa62acb50f531bdd6de824297e12597b0da8439a69c0ee8fb3`

The REVIVAL audit contains a different earlier digest (`14ce481a...`). Treat the actual ZIP bytes and matching sidecar as the verified reference for this file, and retain the mismatch as provenance history.

The ZIP has 135 files and the root HTML release marker is `v0.1.628`. It is a local candidate, not a merged GitHub source snapshot. Some of its `release-audit.json` post-release fields refer to earlier v0.1.590/v0.1.622 checks; they are not evidence of v0.1.628 CI or deployment acceptance.

## Concrete gap against the rebuild branch

The branch's root legacy source still matches the recovered v0.1.625 baseline. Its 2.0 catalogue includes THROAT by Goaty and sets `legacyPath: "throat-lab.html"`, but the branch root has no `throat-lab.html` and no vocal-tract runtime modules. The 1.0.628 archive includes:

- `throat-lab.html`
- `apps/audio/vocal-tract-app.js`
- `apps/audio/vocal-tract-worklet.js`
- `apps/audio/vocal-tract-mp3-worker.js`
- An updated shared `apps/audio/vocal-lexicon.js`
- An Echonoise runtime revision with direct phrase-to-THROAT handoff
- The shared 3 MB pronunciation dataset (also present in the current branch at the same path/size)

Do not add a placeholder or fake route. Bring forward the real app and its exact script integrity pins, then test browser audio, WAV export and optional MP3 worker separately. The current legacy browser source already has a shared override store, but it does not include the new direct Echonoise-to-THROAT UI handoff in its current revision.

## Release assembly requirements

- Root `index.html` must be the new 2.0 shell.
- Preserve all legacy app documents, worker/data folders and relative asset paths.
- Preserve the recovered legacy homepage as `original.html`; 2.0 fallback hash links and personal-tool links must point there, not back to the new homepage.
- Keep direct standalone app routes at their stable root paths and special fragments.
- Add deterministic copy/collision checks so a legacy file cannot silently overwrite the new 2.0 root.
- The old runtime registers a root-scoped `service-worker-current.js`. Design/test a deliberate replacement before a same-path cutover. Do not assume the v0.1.625/v0.1.628 worker can safely cache a new 2.0 homepage.
- Preserve local storage, IndexedDB, OPFS, project backups, browser handles, and static content caches. Never purge storage to make a deploy look clean.

## Status

No THROAT source files have yet been copied into the GitHub rebuild branch by this reconciliation note. The archive is verified and available locally; file-level merge/reconciliation is still the next implementation task.
