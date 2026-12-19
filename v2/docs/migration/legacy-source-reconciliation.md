# Legacy source reconciliation

**Checkpoint:** 11 December 2026  
**Repository:** `stelioswinters/curioid`  
**Active rebuild:** `rebuild/curioid-2.0-foundation`


**Current 2.1 state - 19 December 2026:** Working branch `rebuild/curioid-2.0-foundation`, PR #56 open and unmerged. Candidate head `47d21d67dfcc8ba3fc47122d6c56f5f643a258b1` passed both exact-head workflows 76/76 with zero failures. Canonical registry remains 57 primary experiences, 56 dedicated routes and 15 nested modes; Doors98 remains 186/186 native launch paths with 0 pending. The older 11-14 December entries below are provenance history; use [the completion matrix](../COMPLETION-STATUS.md) for current remaining work and release boundaries. The TypeScript lexical storage resolver now reports 173 unresolved localStorage argument expressions across 11 modules. The 14-module owner contract, 12 bounded key families and current residual distribution are documented in [the owner inventory](computed-localstorage-owner-inventory.md).

## Verified recovery

The Library contains `CURIOID-v0.1.628-FINAL-GITHUB-SOURCE.zip` and a matching `.sha256` sidecar. The archive SHA-256 was recomputed from the materialized bytes and matches the sidecar:

`1e4297373c0581fa62acb50f531bdd6de824297e12597b0da8439a69c0ee8fb3`

The REVIVAL audit contains a different earlier digest (`14ce481a...`). Treat the actual ZIP bytes and matching sidecar as the verified reference for this file, and retain the mismatch as provenance history.

The ZIP has 135 files and the root HTML release marker is `v0.1.628`. It is a local candidate, not a merged GitHub source snapshot. Some of its `release-audit.json` post-release fields refer to earlier v0.1.590/v0.1.622 checks; they are not evidence of v0.1.628 CI or deployment acceptance.

## Historical gap against the rebuild branch (superseded by the current update below)

The branch's root legacy source still matches the recovered v0.1.625 baseline. Its 2.0 catalogue includes THROAT by Goaty and sets `legacyPath: "throat-lab.html"`, but the branch root has no `throat-lab.html` and no vocal-tract runtime modules. The v0.1.628 archive includes:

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


## Compatibility bridge and assembly guard added

- The 2.0 shell now points legacy personal-tool links and hash-based compatibility launches to `original.html`. Direct routes with explicit legacy paths continue to use their stable root-level URL.
- The combined-release assembler copies the legacy static tree beside the already-built Astro output, moves only the old root homepage to `original.html`, and never overwrites the new `index.html`.
- The assembler checks every catalogue-declared legacy route before copying, rejects path traversal, and fails closed on non-identical file collisions. The root legacy service worker is excluded so it cannot overwrite the new transition worker.
- A release-assembler regression test covers old-home preservation, new-home preservation, safe worker replacement, missing routes and collisions.
- The new root transition worker uses the same `/curioid/` scope but does not call `skipWaiting()`, does not delete original-edition caches and only manages its own `curioid-v2-runtime-shell` cache. The layout registers it using a release-pinned URL and the normal service-worker update lifecycle.
- The exact THROAT app document, main app controller and shared lexicon upgrade remain the critical source-recovery gap. Only its original AudioWorklet, optional MP3 worker and LGPL notice have been committed so far. The v0.1.628 archive remains the verified reference; no placeholder route has been introduced.
- The assembly script is available as `npm run assemble:combined` but is intentionally not called by the release workflow until every registry-declared legacy route and all required app assets have been recovered. It must pass before any same-path live release.


## Current THROAT reconciliation and exact-head test batch - 11 December 2026

The historical gap above is now superseded by the source committed to the active rebuild branch.

- Current branch at recovery: \`rebuild/curioid-2.0-foundation\`.
- PR #56 remains open and unmerged. At recovery its head was \`6131ff6c0539a82fe9c1a2ab81314e9f34ac0061\`.
- The branch now contains the real \`throat-lab.html\`, \`apps/audio/vocal-tract-app.js\`, \`apps/audio/vocal-tract-worklet.js\`, \`apps/audio/vocal-tract-mp3-worker.js\`, \`apps/audio/vocal-lexicon.js\`, the LAME.js notice, and the Echonoise handoff update. The new THROAT route is no longer a placeholder or missing file.
- The catalogue's \`throat-lab\` entry resolves to the same \`throat-lab.html\` route.
- THROAT uses the shared \`data/audio/vocal-lexicon-data.json\` dataset, verifies its bytes through the lexicon module's SHA-256/SRI declarations, and reads \`curioid-echonoise-state-v1.vocalPronunciationOverrides\` without becoming a second write owner.
- Echonoise now offers handoff from Vocal Synth, Lexicon Lab and the pronunciation comparison tool. It opens the stable \`/curioid/throat-lab.html?phrase=...\` route.
- Native WAV export is part of the local app. MP3 remains optional and lazy: its worker and external LAME.js dependency are only requested after the visitor selects MP3 export.
- A focused THROAT audio review found that failed AudioWorklet initialization could leave the just-created AudioContext open. The next code batch changes initialization to use a shared in-flight promise, local graph construction and fail-safe context closure before exposing the audio nodes.
- The same batch adds static route/source/hash/SRI/storage-owner contracts, a real Chromium workflow that exercises AudioWorklet failure cleanup and retry, shared pronunciation overrides, phrase performance, local recording and WAV structure, and promotes the release-assembler regression test into the normal \`npm run check\` gate.
- No live deployment, production branch merge, cache purge, visitor-storage operation or migration of real user records is part of this batch.

### Exact current GitHub baseline and release boundary

- \`main\` is currently at the empty-tree commit \`3855c3527db6b5ea1d71f32cba907b728f1c86a5\`; its parent and the rebuild branch merge base are \`4fb229efa31144272f51c03135b5de3475507421\`, the last full v0.1.625 legacy source snapshot.
- GitHub compare reports the rebuild branch as 32 commits ahead and 1 behind current \`main\`. PR #56 reports \`mergeable=false\`. Do not merge the PR into the empty tree or try to resolve this by blindly merging main into the feature branch. Preserve the full legacy source and explicitly reconcile the base when all acceptance gates pass.
- The most recent exact-head workflow observed at recovery was push run \`48804789268\` for \`6131ff6c...\`. The registry, storage contracts, dependency installation, type-check and Astro build stages had passed; Chromium installation was still in progress. Previous successful CI commits do not prove this newer THROAT source is accepted.
- The custom-domain probe remains HTTP 403 to the automation runner. Production delivery, cache behavior and response headers are unverified. No production deployment is claimed.

### Next highest-priority actions after this batch

1. Require the exact new head to pass the THROAT static and Chromium checks, the existing storage browser suite and the four-viewport homepage workflow. Review the browser output and fix only concrete failures.
2. Run the combined-release assembler against the actual complete source tree. Resolve every route/path collision and missing declared route. Keep the new root shell, \`original.html\`, direct legacy routes and worker transition isolated and deterministic.
3. Add comprehensive browser route parity for all primary experiences and aliases, then test direct app launches and return paths at desktop, tablet and phone sizes.
4. Proceed with one representative synthetic-data storage migration pilot only after the combined route map is intact. Do not migrate all apps or real visitor storage.
5. Keep PR #56 unmerged and the live site untouched until the full blueprint acceptance, owner-side hosting checks and explicit release approval are complete.


### Exact-head SRI failure and correction - 11 December 2026

- Exact-head push run 48806681623 failed in the new THROAT static integration test after registry, app-host, homepage type-check, storage contracts and release-assembler tests passed.
- The failing assertion exposed a genuine stale SHA-384 SRI value on the dynamically loaded Echonoise lexicon script. The pinned value did not match the committed `apps/audio/vocal-lexicon.js` bytes.
- Updated the THROAT script integrity pin to the SHA-384 digest calculated from the exact committed lexicon file: `sha384-ohMjaKyYZ6yM6IcwPEzTYnCnD12rRxoZkHhqAQ1ZYT7oa5jGgNL32N0l2jrhPR5o`.
- The failure was caught before Chromium or visual tests ran. The new exact-head run must pass the static integrity test and all subsequent browser/build stages before this correction is accepted.


### THROAT browser failure diagnosis and next integration gate - 11 December 2026

- Exact-head push run \`48807800435\` on \`bdb769b4acb4f503939e8ea9854f171cb0c13be8\` passed the catalogue, app-host, strict homepage type-check, storage contracts, release-assembler fixtures, THROAT static SRI/data/ownership contracts, Astro checks/build and Chromium installation.
- The dedicated THROAT browser test reached its deliberate AudioWorklet-failure setup but timed out waiting for \`AUDIO UNAVAILABLE\`. The current evidence points to a test interception mismatch: the test had used a glob that did not reliably prove that Chromium's AudioWorklet module request was intercepted. The test now uses a URL regex, records the intercepted request count, waits for either outcome, and explicitly asserts that the first request was blocked and the app reported the expected failure before retrying.
- The correction preserves the real browser engine and actual production AudioWorklet; it does not replace the synthesizer with a mock.
- The next workflow also runs \`npm run assemble:combined\` against the real repository root and exact built 2.0 site, not just the temporary fixture used by the unit regression. This is the first actual same-path release assembly gate. A successful assembly uploads the exact static output as a short-lived GitHub Actions artifact for inspection; it is not a deployment or release approval.


### Actual combined-release assembly and route-parity contract - 11 December 2026

- Exact-head push run \`48808371246\` on \`27afd5614ebab4a471162aeddfb8352edfc999f1\` passed the normal registry, app-host, type, storage, Astro build and release-assembler fixture checks.
- The new actual-root \`npm run assemble:combined\` step also passed. It assembled the built 2.0 \`index.html\`, copied the preserved legacy source to \`original.html\`, retained every catalogue-declared direct route, and used the transitional 2.0 service worker. It reported four unique direct legacy document paths: \`applications-tools-apps.html\`, \`espen-pro.html\`, \`music-audio-apps.html\` and \`throat-lab.html\`. The two app entries that share the tools page retain their own hash fragment selectors.
- The exact combined output was not uploaded because the subsequent THROAT Chromium gate failed; artifact upload is success-gated. No release package is being marked accepted.
- The same run confirmed why Playwright network routing is not a suitable way to simulate the AudioWorklet failure in this environment: Chromium does not expose the AudioWorklet module request to the page route handler. The browser test now wraps the first \`AudioWorklet.addModule\` call at the browser API boundary, returns one controlled rejection, and passes the second call through to the real browser AudioWorklet module. This continues to exercise the real production module and graph on retry.
- The registry check now verifies the complete launch contract: every primary experience either resolves through the legacy runtime's \`ROOM_INFO\` or has a real declared standalone HTML route; every nested workspace mode resolves through \`ROOM_INFO\` or the stable workspace alias registry. This protects all 49 primary IDs and all 15 nested modes, not just the handful of direct routes.


### Same-path service-worker transition browser acceptance - 11 December 2026

- Added a real Chromium test against the actual assembled \`v2/dist\` output, not a mock worker or source-only assertion.
- The test seeds synthetic entries into both the old versioned cache naming convention and the legacy scope-prefixed cache convention before registering the new worker at the exact \`/curioid/\` path.
- It also seeds one synthetic localStorage value and one synthetic IndexedDB project record, then verifies that worker activation preserves both caches and their contents, both browser-storage sentinels and the exact scope.
- The test confirms the new \`curioid-v2-runtime-shell\` cache precaches the new homepage and its homepage controller, then simulates a network outage and requires a successful offline navigation from the cached shell.
- Only synthetic browser data is used. No real visitor database, cookies or application settings are opened or modified.
- The workflow now runs this acceptance immediately after the THROAT Chromium test and after the combined release has been assembled.


### THROAT Chromium module-request observation correction - 11 December 2026

- Exact-head push run \`48809839344\` on \`4536a32260be2a5f732ddb28defa8ea4dde982f2\` passed registry/source launch compatibility, storage contracts, Astro type-check/build, the actual combined-release assembly and Chromium installation.
- The controlled AudioWorklet API failure and retry progressed beyond the previous interception issue. The second context entered the real \`addModule()\` path and the app reached its active voice state.
- The remaining assertion failed only because Playwright's page-level response event did not report the AudioWorklet module fetch. Chromium performs this module load from the audio execution context; it is not a reliable page-response-log signal in this runner.
- The browser suite now treats the successful second \`addModule()\` call plus \`VOICE ACTIVE\` and an open second AudioContext as the behavioral proof. The static suite separately verifies the exact worklet file, processor registration name and source path. Ordinary script/lexicon/data requests remain checked through the response log.
- This is a test-observation correction, not a bypass of the real browser worklet. The retry still loads the production AudioWorklet source.


### First application migration pilot: One-Button Ritual - 11 December 2026

- Preserved the stable `one-button-ritual` experience ID and original legacy launch route.
- Added a dedicated 2.0 route at `/curioid/apps/one-button-ritual/`, now selected by the homepage catalogue and other launch selectors for this one migrated experience only.
- Moved the 50-round timing game into a standalone app module using `ExperienceHost` with pause, resume, save, disposal and registered cleanup.
- Restored the second target and two-ended pointer in the round-25+ dual-lock phase, alongside tightening tolerance and the source-derived accelerating timing curve.
- The one-time legacy score input is the exact key `curioid-ritual-best-chain-v4`, read only via the allowlist. It is not deleted or rewritten. New best-chain state belongs to `one-button-ritual` in the 2.0 IndexedDB store, with the update serialized through a Web Lock.
- Added focused rules assertions and a Chromium acceptance path for first launch, zero-value legacy migration, a real aligned press, app-owned IndexedDB persistence, reload recovery, untouched legacy key and homepage route.
- Static checks and build passed on current pilot head `c9bbfa58f5994f8411cd300e044c798373fa16d1`; actual combined release assembly passed and Chromium browser verification is running. Do not mark the pilot accepted until the exact current workflow completes all stages successfully.
- Astro's nested page-script manifest path was not available to the static prerenderer. The page now loads a Vite-prebundled static app entry instead; `npm run dev` and `npm run build` create this bundle first. This also avoids introducing a runtime bundler dependency for the deployed static site.

### Updated next priority after pilot

- Complete the exact-head full workflow, including the One-Button Ritual browser migration/save test, existing THROAT, service-worker, IndexedDB/OPFS, route assembly and four-viewport screenshots.
- If the pilot passes, migrate Doors98/Sandbox as the next distinct owner/lifecycle pilot, preserving existing project records and route aliases.
- This 11 December reconciliation is historical. The 14 December rebuild handover supersedes its route count: 44 of 56 primary experiences now have dedicated 2.1 routes, with 12 remaining parent-studio or feature-parity gates. Do not infer CI verification for the latest implementation batches until their exact-head push and PR workflows pass.


### Second application-family pilot: Doors98 host and hosted Sandbox - 11 December 2026

- Added `/curioid/apps/doors98/` as the 2.0 desktop-host route. The existing stable registry IDs remain `dead-interface` for Doors98 and `sandbox-os` for Sandbox.
- The Sandbox catalogue item resolves to `/curioid/apps/doors98/?workspace=sandbox-os`; there is one desktop shell, with Sandbox mounted as a child under the `doors98-hosted` presentation.
- Extended the shared manifest contract with an optional `parentId`. `ExperienceHost` requires a parent for `doors98-hosted` presentations and rejects self-hosting or parent declarations on non-hosted apps.
- The Doors98 desktop preference owner is `dead-interface` / `dead-interface/desktop`. The Sandbox document owner is `sandbox-os` / `sandbox-os/workspaces`. Parent and child use separate app-storage adapters and a nested `ExperienceHost`.
- Sandbox supports HTML/CSS edit, static preview, save, reopen, import and export. The preview has an empty iframe sandbox token set and a restrictive CSP: scripts, network, same-origin access, forms, frames and objects are blocked.
- The worker precaches the new Doors98 route and its separately built `generated/doors98.js` entry. The app bundle is built only by the explicit Doors98 bundle build script, not downloaded on the homepage.
- The legacy source inventory continues to list `Doors98_C_Memory`, `curioid-user-desktops-v1`, `curioid-user-worlds-v1` and `curioid-os-studio-drafts-v1`. The 2.0 pilot does not open or upgrade these databases, nor does it import or clear browser-held files or handles.
- Added manifest, route, storage-isolation and Chromium browser acceptance scripts. The browser test uses only synthetic inputs and asserts that legacy databases are not created as a side effect.
- Scope boundary: this is the first Doors98/Sandbox lifecycle and storage-ownership slice. The complete legacy desktop, its full program library, room/key system, Downloads integration and v86 Virtual PC are not migrated yet. The untouched legacy app remains available as a fallback until those individual capabilities pass parity.
- Exact-head CI is required before accepting this pilot. Do not mark the family complete based on build or static assertions alone.


## Historical 14 December 2026 canonical 2.1 checkpoint (superseded)

The active branch is `rebuild/curioid-2.0-foundation`, PR #56, open and
unmerged. The current canonical registry has 56 primary experiences and 15
nested workspace modes. It registers 55 dedicated 2.1 primary routes; the
only primary entry without its own `v2Path` is `sandbox-os`, intentionally
hosted within Doors98. The 78-game DUO collection has its own route.

The recovered v0.1.628 archive is checksum-verified (135 files,
SHA-256 `1e4297373c0581fa62acb50f531bdd6de824297e12597b0da8439a69c0ee8fb3`).
Forty-eight original experiences remain active after the user-directed Aura
Workbench retirement, and eight user-supplied standalone games bring the
active catalogue to 56. Original stable IDs and all 15 workspace-mode IDs
remain preserved.

The DUO mobile diagnostics layout had a real 390px overflow because the
migrated route was not applying its legacy inline stylesheet blocks. The
2.1 builder now emits the original 17 pre-foundation and 14 post-foundation
style blocks as two same-origin SHA-384/SRI-pinned stylesheets and the shared foundation sheet. All three are emitted by the Astro route as native document-head links in base → foundation → overrides order (not through raw head injection). The builder writes exact-source SHA-384 integrity values, and the verifier compares generated HTML, CSS payloads and integrity metadata against the protected original source.
The Chromium test asserts the applied modal/report styles and then checks
phone width and all 78 games. Exact-head push and pull-request workflows are
the acceptance gate for this correction; do not mark it passed until both
latest runs finish successfully.

The 1.0-to-2.1 transfer is not a complete migration of every stored visitor
record or every legacy capability. The storage adapter is a read-only,
owner-labelled preflight foundation. A source audit of the DUO document and all
14 pinned modules now confirms one persistent profile key, one retained legacy
profile key and no direct per-game storage calls. The game fields inside that
profile still need owner-specific schema mapping and fixtures before any
per-game transform is enabled. The inventory still identifies unaudited
dynamic extension databases, full OPFS paths, Blob/file boundaries, complete
app-level localStorage migration matrices, and per-app versioned
transforms/read-back checks. The full legacy
Doors98 program library, room/key system, Downloads integration and v86
Virtual PC also remain outside the first hosted-desktop pilot. Original apps,
stores and keys remain intact as compatibility/fallback owners.

Release gates still include exact-head CI, full DUO 78-game/profile/online
parity, Food Foundry balance/enjoyment review, Espen Pro physical
screen/camera-permission review, cross-app accessibility and low-end-device
review, offline/update and backup/rollback verification, security/CSP/SRI
and cache/header audit, and a reproducible release artifact/checksum. PR #56
is not merged and the live site/main branch remain untouched. No real visitor
data has been opened, moved, cleared or rewritten by these synthetic
acceptance runs.
