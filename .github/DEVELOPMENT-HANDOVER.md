# CURIOID Development Handover

## Recovery checkpoint — 2026-12-10 04:15 Europe/Athens

- **Repository:** `stelioswinters/curioid`.
- **Production:** `main` remains `d20f7305972ff26100b237c70293bf4bafee7a42`, visible release `v0.1.621`. No merge, production deployment, domain change, cache purge or visitor-browser data operation was performed.
- **Working branch:** `feat/umbra-standalone-lazy-20261209`; source checkpoint before this inventory refresh: `7c7e8d0d6f66c10cf472ef5c57f36b32b5342fd4`.
- **Recovered unfinished work:** PR #53 (Doors98) and stacked PR #54 (Food Foundry) remain open/unmerged. The integration branch also contains independent UMBRA and Echonoise lazy modules. No historic ZIP was treated as authoritative over the Git branch.
- **Doors98:** Chromium confirms that scrolling the Start menu exposes the system footer and the shutdown control is genuinely hit-testable. The old test's page-scroll behavior has been replaced with menu-local scrolling.
- **Food Foundry:** the focused two-mode home and seeded Expedition vertical slice remain in the integration branch. Preserve its Pantry save namespace, reward ledger and permanent discoveries.
- **UMBRA:** its standalone lazy module and stable `umbra-os` route remain integrated; exact-head browser acceptance is still required before release.
- **Echonoise:** the separate module retains the stable `echonoise-os` route, six storage identities, Kernel/Exchange exports and optional pronunciation resources. The `ARCADE_STATS_KEY` temporal-dead-zone bug was fixed by moving the key beside the initial storage identities, before the storage listener.
- **Echonoise root cause fixed:** the extracted module called `createDoorsTextElement()`, which only existed in the shared category script's private lexical scope. This caused `ReferenceError` in `updateTaskbar()` before the main click router and native adapter were registered. The standalone binder now defines its own text-only `createEchonoiseTextElement` helper and all 70 uses were redirected to it. A regression test verifies the helper is local, rejects any remaining `createDoorsTextElement(` references inside the binder, and checks that text is assigned with `textContent`.
- **Current integrity chain:** Echonoise module SHA-256 `f786d9dda21259ccaafd87fce5cad870ab701ebef2a3aceac85c213b6970831c`, SRI `sha384-vHqphqcUHis/Inl3cyK20+PEan6yKppd4uki30PBhHEXHAovZ+BhodNU/Eg27eg/`; OS category SHA-256 `1c538f5ae135e8dc768ca81db706fd51f80a3bb0b415153cfad8075aedf1b1a8`, SRI `sha384-eufG4GiHr+ELZ2hOYN4IOYinXyZpMM1HJUn/RnDCJwMTf088u4y9RfdMjendiLyG`; runtime SHA-256 `0f1a8b21a33e3bd620871c6034a56a407201f9e95c6f263c48f4fe5e7d174582`, SRI `sha256-DxqLIaM+O9YghxxgNKVqQHIB+elcbyY8SPT+Xn0XRYI=`; homepage SHA-256 `87cb7ef962945f19fcde245b720641d4f98be065f385fd99f6b7086ac3e05a54`. The offline worker is now pinned to the same module, category, runtime and homepage identities.
- **Verification:** the helper regression test is passing in the Node suite. The latest Actions run had only the known inventory and offline-worker homepage-pin mismatches; the worker's homepage cache key and all inventory source/blob/digest records are now being synchronized. The exact-head run after this checkpoint must verify static checks, actual Chromium Vocal Synth and Piano Roll behavior, disposal, catalogue launch and offline reload.
- **Release gate:** do not call this a final package, merge or deploy until the actual app workflows, studio interaction/disposal, Chromium catalogue checks and offline reload pass on one exact commit. The live custom domain remains unverified behind its Cloudflare challenge.
- **Next action:** run exact-head acceptance against the synchronized branch. If Vocal Synth now creates its window, continue through Piano Roll, keyboard/shortcut flows, save/load, teardown/reopen and offline reload. Fix any newly exposed private-scope dependencies in the standalone UMBRA/Echonoise modules, refresh the full integrity chain, and keep the feature branch separate from production until all checks pass.

### Integrated work recovered and completed

**Doors98 native OS**
- Keeps the OS room in a body-level overlay to escape catalogue stacking contexts, then returns it to its original DOM position when closed.
- Uses the full-width native workspace, keeps Bella above the taskbar, clamps saved/dragged positions and recalculates overlay positioning after resize.
- Retains real-browser Start-menu, taskbar, shutdown and timed-reboot acceptance.

**Food Foundry**
- Replaces the old miniature Nourish desktop entry with a focused two-mode Food Foundry home while keeping the stable `food-alchemy` project ID.
- Includes the separate lazy Expedition engine. Runs are seeded, versioned and bounded, with six customer services, generated orders, resources/actions, events, upgrades, scoring, outcomes and an idempotent reward ledger.
- Keeps Expedition state additive inside the existing `curioid-food-foundry-v2` Pantry save and separate from Kitchen Market state. Legacy v1 data, theme/layout keys, Pantry, Discovery, Recipe Library, Trash, Shopping List and Kernel/Exchange contracts remain intact.
- Browser acceptance covered all six services, unique permanent rewards, save/reload resume, deletion to Trash and permanent deletion that does not resurrect.

**UMBRA extraction**
- Moves the image/composition editor into its own independently integrity-checked `projects-os-umbra.js` lazy module.
- Keeps the existing `umbra-os` project ID and public route, document recovery, appearance preferences and Kernel adapter ownership.
- Health Check now inspects the actual UMBRA module for its effect registry and controls, counts all six fullscreen-capable desktop worlds, and expects all four OS lazy modules.

### Recovery and integrity fixes

- Repaired stale Health Check assumptions left behind by the UMBRA extraction: editor source location, tool-control source, six-world fullscreen census and four-module lazy-loader inventory.
- Repaired the Health Check runtime SHA-256/SRI pin. Recalculated the site runtime URL/SRI, homepage digest and root service-worker manifest to match exact committed bytes.
- Extended the standalone release verifier and Node regression tests to check the Health Check lazy loader, homepage runtime pins and service-worker runtime/homepage hashes together.
- Retained the standalone release verifier as a required CI step before Chromium acceptance and packaging.
- Earlier recovered fixes remain included: root worker manifest count is derived from its expected manifest; Food Foundry/Expedition, shared core loader, OS category SRI and offline hashes are synchronized; deterministic Expedition rewards and browser action-panel interactions are covered; workflow cleanup remains manual-only and guarded.

### Exact-head verification results

- **Static release verifier:** 666 checks passed.
- **Node regression suites:** five suites, 79 tests passed.
- **Chromium:** all 61 registered project routes exercised; all seven category bundles loaded successfully; all 15 workspace aliases remain covered by the browser suite.
- **Offline:** 48/48 expected assets precached and offline reload passed across seven categories.
- **Functional checks:** Doors98 shutdown/reboot and taskbar/Start overlay; Food Foundry seeded Expedition with six services and six unique permanent rewards plus permanent-delete persistence; Chambers of Echoes generation, Vocal Synth, Piano Roll and Pip response.
- **Health diagnostics:** 170 passed, 12 warnings, 0 failures. The read-only destructive-action guard passed; layout scan reported no overflow or truncation findings.
- **Warnings are not failures and are not silently dismissed.** The run reported response-header gaps on the local CI host, unavailable Cloudflare cache metadata, static HTML/JavaScript sink inventory findings that require source review rather than automatic vulnerability conclusions, declined persistent-storage permission, no usable WebGPU adapter, partial Core Web Vitals exposure, sampled main-thread/animation-frame delays, p75 interaction timing of 320 ms, and no registered `.curioidbackup` artifact in the test Browser Vault.

### Outstanding verification and roadmap

- PR #53 (Doors98) and PR #54 (Food Foundry) remain open/unmerged and historically stacked. The combined UMBRA integration branch contains their cumulative work, but neither PR nor `main` was changed by this task.
- Production custom-domain HTML/assets, response headers, service-worker delivery and Cloudflare cache behavior remain unverified because automated access is blocked by the Cloudflare challenge. A successful Pages branch preview does not prove production delivery.
- Still owner/device dependent: physical Android/iOS acceptance, real screen-reader and zoom testing, two-device DUO testing, human game-balance/playtesting and a real-browser full-system backup/restore exercise.
- **Next code task: Echonoise extraction.** Move its editor into an independently integrity-checked lazy module, preserve every existing storage key and Kernel/Exchange contract, and keep the pronunciation lexicon/data optional and lazy. Then continue with incremental Aura feature rehoming. Keep HYPNOGRAFT standalone and Sandbox hosted by Doors98.
- Continue investigating the measured interaction and main-thread performance warnings without sacrificing functionality or weakening acceptance tests.

No production merge/deployment, DNS or Cloudflare setting change, cache purge, branch deletion or user-data migration was performed in this checkpoint.

---

## Historical candidate and recovery notes

The sections below preserve the history of earlier candidate states. Their branch names, PR states, release markers, test results and deployment descriptions are historical and are superseded by the current v0.1.621 checkpoint above.

# CURIOID Development Handover

## v0.1.621 release candidate — 2026-12-08 (Europe/Athens)

- **Branch:** `audit/live-v0.1.620-reconciliation` (PR #52), based on `d7543fb7dc28e77c6f13c71f83b79d52d80c8365`.
- **Candidate:** v0.1.621. This is a release candidate, not a live deployment.
- **Confirmed CI issue:** the prior browser test counted a deliberately mounted Doors98 blue-screen panel as a launch error because it ignored the hidden ancestor. The browser test now walks ancestor visibility and excludes the intentional shutdown panel from launch-error checks. Genuine visible load/runtime errors still fail the test.
- **New lifecycle coverage:** the browser suite activates Doors98 shutdown, verifies the intended SYSTEM HALTED/recovery screen, activates reboot and waits for the desktop to return to READY.
- **Catalogue coverage:** Playwright opens/closes all 61 registered project routes and verifies all 15 direct-link workspace aliases, then exercises the suite's standalone apps, desktop features, offline reload and responsive checks. This is route/targeted interaction coverage, not a claim that every possible interaction has been exhaustively played by a human.
- **Release integrity:** all nine active HTML release markers, Curioids build marker, root worker release ID, nested HYPNOGRAFT document marker, audit identity and package workflow filenames are aligned to v0.1.621. Root and nested worker digests are recalculated from the updated page bytes.
- **Release gate:** do not merge or deploy until the exact v0.1.621 commit passes static verification, regression tests and full Playwright/Chromium acceptance. Custom-domain delivery remains unverified due the Cloudflare challenge; no DNS or Cloudflare zone settings were changed.

## Recovery and verification checkpoint — 2026-12-08 (Europe/Athens)

- **Repository:** `stelioswinters/curioid`; default branch `main`.
- **Recovery PR:** [#52](https://github.com/stelioswinters/curioid/pull/52), branch `audit/live-v0.1.620-reconciliation`.
- **Source release:** v0.1.620; the candidate restores the maintenance tree omitted from the original web upload.
- **Latest candidate changes:** clean one-entry public update history; compact/expand presentation for the three native OS roots; Health Check GET/content validation for Chroma Loom, DUO and Doors98; 61 sequential project launch routes and 15 workspace aliases in Playwright acceptance; synchronized runtime/SRI and root service-worker digests.
- **Static release verification:** 657 assertions pass. All 63 Node regression cases pass across five suites. All helper scripts pass `node --check`.
- **Expanded Chromium acceptance:** submitted to GitHub Actions on this checkpoint; the result must be read from the exact head commit and must pass before merge.
- **Local Chromium limitation:** this runner blocks localhost navigation with `ERR_BLOCKED_BY_ADMINISTRATOR`; the GitHub-hosted Playwright runner is the authoritative browser test environment.
- **Production delivery:** previous Pages build succeeded, but automated custom-domain probes receive a Cloudflare challenge and an earlier extraction showed v0.1.617. Current custom-domain HTML, worker, caches, headers and asset hashes remain unverified until a challenge-free owner/edge path is used.
- **Not claimed as complete:** physical iOS/Android/private-browser checks, screen-reader/zoom acceptance and physical two-device DUO/TURN/reconnect testing.
- No DNS, Cloudflare zone rules, visitor data or user browser storage were changed.


The sections below retain the pre-merge recovery history. Treat their snapshots of an open PR, old `main` version or pending release as historical, not current.

**Recovery checkpoint:** 2026-12-08 (Europe/Athens)  
**Repository:** [stelioswinters/curioid](https://github.com/stelioswinters/curioid)  
**Default branch:** `main`  
**Purpose:** Record the verified state after the interrupted development session. This is a handover record, not a release.

## Historical pre-merge integration workspace — 2026-12-08 (Europe/Athens)

### Single working branch

- **Branch:** `integration/curioid-final-2026-12-08`.
- **Final candidate identity:** **v0.1.617**. This uses the highest release identity already present in the active release workstreams; it does not invent a further version number.
- The integration commit preserves the history of the v0.1.616 repair PR, the v0.1.617 DUO peer-auth PR, the Cloudflare delivery-runbook PR and the latest handover PR as merge parents. Its first-parent source tree is the latest PR #45 candidate.
- The tree selectively carries forward the peer-auth code and matching browser/static tests from PR #46 on top of the latest PR #45 source. It does not replace newer PR #45 fixes with the older base snapshot from PR #46.
- The latest runbook and handover content from PRs #48 and #50 is carried into this same tree.

### Included changes

- All PR #45 Health Check fixes, cooperative scan yielding, release integrity/SRI/offline worker corrections, update-prompt lease/BFCache work and CURIOID home accessibility target repair.
- PR #46 DUO mutual invite proof: random 256-bit session invite secret, fresh nonce challenges, mutual HMAC-SHA-256 verification, protocol-13 message guard and the `duo-v17-` peer namespace. Secret does not travel in PeerJS packets or the URL. The proof authenticates possession of a shared session code only, not a real-world identity or account.
- PR #46's 12 dedicated peer-auth unit/structural tests and its two-browser invite-direction/online match acceptance.
- A single `v0.1.617` release identity across all nine active HTML documents, Curioids build metadata, root service worker and release audit. The worker's exact root-level HTML and peer-auth asset SHA-256 entries are synchronized to the integrated files. HYPNOGRAFT retains its separate nested worker boundary.
- Updated release inventory: 107 tracked files, 95 public files, 70 public JavaScript files, 76 JavaScript syntax files, 64 local SRI pins and 62 root service-worker hash entries. These are source inventory targets for the combined branch's verifier.

### Verification evidence and remaining gate

- PR #45 exact head `82f03b0a27d341c58be98e95b26567c811a7c8cd`: push workflow [#1111](https://github.com/stelioswinters/curioid/actions/runs/47980422980) and pull-request workflow [#1112](https://github.com/stelioswinters/curioid/actions/runs/47980430988) both passed. Health Check: 161 passed, 0 failures, 13 warnings.
- PR #46 exact head `49ce69fca17fe2aaa4b2d4233eeff87d7f84d196`: full push workflow [#1102](https://github.com/stelioswinters/curioid/actions/runs/47931022401) passed peer-auth tests, static release verification and Chromium two-browser online acceptance. Its independent PR-event workflow had no matching run at that checkpoint.
- PR #48 push/PR workflows [#1092](https://github.com/stelioswinters/curioid/actions/runs/47912395841) and [#1093](https://github.com/stelioswinters/curioid/actions/runs/47912472815) both completed successfully.
- PR #50 push/PR workflows [#1118](https://github.com/stelioswinters/curioid/actions/runs/47981971756) and [#1119](https://github.com/stelioswinters/curioid/actions/runs/47982013857) both completed successfully.
- **Combined integration verification completed — 2026-12-08:**

- Exact integrated source head: `93738fec8214592650c9ddf7c5ce787a2952528f`, branch `integration/curioid-final-2026-12-08`. Comparison with `main`: **121 commits ahead, 0 behind**.
- Draft PR [#51](https://github.com/stelioswinters/curioid/pull/51) is open and mergeable. It remains deliberately unmerged and undeployed.
- Exact-head push workflow [#1152](https://github.com/stelioswinters/curioid/actions/runs/47999635504) and PR workflow [#1153](https://github.com/stelioswinters/curioid/actions/runs/47999643904) both completed successfully.
- Both workflows passed CI helper syntax checks, 22 District Dash seeded/rules tests, 12 DUO peer-auth tests (34 Node cases total), release hash reporting, release-contract/SRI/CSP/offline-worker verification, and the full Playwright/Chromium catalogue and online/offline acceptance suite.
- Browser acceptance recorded 61 projects, all seven category bundles, 46/46 expected assets pre-cached, offline reload passed, all seven offline categories loaded, DUO two-browser invite authentication passed, zero first-party HTTP failures, zero uncaught page errors, and zero single-letter text stacks in the tested responsive matrix (320–1440px).
- The update-prompt lease regression initially reproduced because the fixture tried to claim `v0.1.617` from a page already at `v0.1.617`. The test now simulates the next release `v0.1.618`; the actual product release remains `v0.1.617`. The full browser suite passed after this correction.
- The successful push workflow created and uploaded the optimized source archive. GitHub artifact ID: `16139464095`; artifact digest: `53ec93b0bab35d9be9f9f42a5bfa6d398db6475477c80f3bf05f2b0c42b67c05`. The inner source ZIP SHA-256 is `00f5f58132af4f0944b698e0d90b4891ec66cf04026cfb6ca3212261775bdc3d`. The workflow ran `unzip -t` successfully. The repository's maximum artifact retention is one day; a verified local copy has been materialized.
- Recovered integration-run failures are explicitly accounted for: verifier syntax quoting, HYPNOGRAFT nested homepage digest, release-audit narrative version contract, release-audit Node test-case count, and the stale lease-test target. Each was fixed on the integration branch; the exact-head push and PR workflows above are green.
- The live custom-domain probe remains skipped/unverified because of the Cloudflare challenge. This is not a production verification result.
- The verification workflow now runs the DUO peer-auth test file and packages a maximum-compression source ZIP with a SHA-256 checksum only after the static verifier and Chromium browser acceptance succeed. No artifact should be treated as valid until that exact-head workflow completes successfully.

### Historical decisions not to merge old branches wholesale

- Historical and stale branches are not being blindly folded into the release tree. In particular, diagnostic PR #43 is based on the v0.1.614-era source and its old release-verifier runs failed; later merged PR #44 and the current PR #45 work supersede its main fixes. Older legacy branches and old release snapshots remain untouched for history/recovery.
- Original PRs and branches remain intact. This integration branch is the single working copy; no branch deletion, force-push, production merge, deployment, cache purge or browser-local user-data operation is performed.

### Pre-merge production status and next action (historical snapshot)

- GitHub `main` remains v0.1.615. The consolidated v0.1.617 candidate is not merged or deployed.
- Live custom-domain version consistency, worker bytes, asset hashes and response headers remain unverified because the automated probe receives a Cloudflare challenge.
- Physical two-device, TURN/relay, adverse-network and reconnect acceptance remain outstanding for DUO.
- Next gate: wait for full CI on this exact integration branch, resolve every failure, and use only the generated artifact from the successful exact-head run.


## Current recovery refresh — 2026-12-08 (Europe/Athens)

> This is the latest verified state and supersedes older checkpoint snapshots below. Earlier dated entries are retained as history.

### Release and production state

- `main` currently points to documentation-only commit [`64bf29c`](https://github.com/stelioswinters/curioid/commit/64bf29cb746e3d893d42205c102e13b929d926eb), merged from documentation PR [#49](https://github.com/stelioswinters/curioid/pull/49). It follows documentation-only commits `794a78e` and `8b31c3f`; the application release ancestor remains [`0c0babc`](https://github.com/stelioswinters/curioid/commit/0c0babc7e8e2cde4281f6d8a4bd54060e20afca1) (“Release v0.1.615 — repair runtime and DUO”). The application source remains **v0.1.615**; GitHub `main`'s `index.html`, `service-worker-current.js` and `release-audit.json` all report v0.1.615. PR #49 changed only this handover document (18 additions, 8 deletions).
- Public-page retrieval on 2026-12-08 produced inconsistent snapshots: the root URL https://stelioswinters.com/curioid/ displayed **v0.1.615**, while a separate crawl of https://stelioswinters.com/curioid/index.html displayed **v0.1.614**. The GitHub `main` source markers are v0.1.615. Cache-busted follow-up requests were inaccessible through the automated reader, and the live worker URL is also inaccessible. This may be stale/path-specific edge caching, but that cause is not confirmed. Treat public cache consistency, delivered worker bytes, asset hashes and production response headers as **unverified**.
- Main-source verification run [#1091](https://github.com/stelioswinters/curioid/actions/runs/47912331956) passed static release/integrity checks and Chromium acceptance on the v0.1.615 source commit. Its live Pages probe was skipped; it is not proof of production asset/header integrity.
- Main-commit verification runs [#1109](https://github.com/stelioswinters/curioid/actions/runs/47932269556) and [#1110](https://github.com/stelioswinters/curioid/actions/runs/47932733325) passed on the earlier documentation-only main commits. Latest main verification [#1116](https://github.com/stelioswinters/curioid/actions/runs/47981222881) passed its overall workflow on exact SHA `64bf29c`, including static release checks and Chromium acceptance, but its captured Health Check report was **157 passed, 3 failures and 14 warnings**. The three failures remained: one non-scrollable spill candidate; runtime category descriptor parse found six of seven; and Vocal Lexicon URL/SRI mismatch. It also emitted a critical-project-pre-cache warning (“no successful response was returned”). The workflow was green because main's current browser test did not yet assert zero Health Check failures. PR #45 contains the corresponding fixes and now asserts zero failures. The live probe in #1116 received HTTP 403 with `cf-mitigated: challenge`, so production delivery remains unverified.
- The verification workflow is read-only (`contents: read`); it is not the publishing workflow. The GitHub Pages publish is a separate automatic workflow. The Cloudflare Pages check on the main merge below produced a preview URL, not a confirmed custom-domain Cloudflare production deployment.
- No application-source change or version bump to v0.1.616/v0.1.617 has reached `main`. Merging documentation PR #47 triggered Pages workflow [#447](https://github.com/stelioswinters/curioid/actions/runs/47932266961); merging documentation PR #49 then triggered Pages workflow [#449](https://github.com/stelioswinters/curioid/actions/runs/47981221543). Both Jekyll build and deploy jobs succeeded; #449 deployed main SHA `64bf29c` and reported environment URL `http://stelioswinters.com/curioid/`. These were documentation-only publishes and did not advance the application version. The Cloudflare preview associated with #47 was `https://c5452f08.curioid.pages.dev`; it is not evidence that Cloudflare production was changed. No manual cache purge, Cloudflare zone-rule change or browser-local data operation was made.

### Open release candidates

**PR #45 — v0.1.616 Health Check/release integrity**

- Open and unmerged; branch `fix/healthcheck-hardening-v0616`, current HEAD [`68a2a4f`](https://github.com/stelioswinters/curioid/commit/68a2a4f517f1f18c9f97b3cbf788d91f24acdf18). Compared with current `main`, the candidate is 52 commits ahead and 3 behind, sharing merge base `0c0babc`. The three main-only commits change `.github/DEVELOPMENT-HANDOVER.md` and `release-audit.json`; reconcile those documentation/audit updates before any eventual merge, rather than overwriting either side blindly.
- Original candidate push/PR workflows [#1085](https://github.com/stelioswinters/curioid/actions/runs/47911165530) and [#1086](https://github.com/stelioswinters/curioid/actions/runs/47911186134) passed before the latest accessibility batch. Latest exact-head push [#1111](https://github.com/stelioswinters/curioid/actions/runs/47980422980) and PR [#1112](https://github.com/stelioswinters/curioid/actions/runs/47980430988) both passed all syntax, DUO rule, release verifier, SRI/CSP, offline manifest and full Chromium acceptance stages.
- The follow-up accessibility commit [`68a2a4f`](https://github.com/stelioswinters/curioid/commit/68a2a4f517f1f18c9f97b3cbf788d91f24acdf18) enlarges the top-bar “CURIOID home” link to a 34px minimum height with 6px horizontal padding, updates the exact `index.html` SHA-256 entry in `service-worker-current.js`, and adds a Chromium regression assertion against the 24×24px target-size warning.
- Latest exact-head Health Check: **161 passed, 0 failures, 13 warnings**. The former 61×17 “CURIOID home” target warning is gone. The remaining 13 warnings are retained and are not reclassified as passes. Seven category bundles, 61 registered projects, 46/46 offline pre-cache, offline reload/category loads, and other catalogue/OS/DUO Chromium checks passed.
- Cloudflare preview checks are not production verification. The live custom-domain response, worker bytes and delivered asset hashes remain unverified because GitHub Actions' live probe receives a Cloudflare 403 challenge. PR #45 remains unmerged; its description explicitly keeps the production verification gate.

**PR #46 — v0.1.617 DUO session invite authentication**

- Open, unmerged; branch `fix/duo-peer-identity-v0617`, current HEAD `49ce69fca17fe2aaa4b2d4233eeff87d7f84d196`. It is stacked on PR #45, not yet safely mergeable as a standalone branch.
- The candidate introduces a random 256-bit session invite code, mutual HMAC-SHA-256 proof with fresh nonces, replay-resistant handshake handling and a protocol-13 gate that blocks game/state-control packets until peer authentication completes. The proof establishes possession of the shared code only; it is not account/real-world identity, anti-cheat or denial-of-service protection.
- Twelve peer-auth unit/structural tests passed. After the recovery fixes below, full push workflow [#1102](https://github.com/stelioswinters/curioid/actions/runs/47931022401) passed: syntax, DUO rules, peer-auth tests, release/SRI/CSP/offline verifier and real-browser Chromium catalogue/offline/online acceptance. The run is push-triggered; no matching PR-event run was present at this checkpoint. The live Pages probe was skipped.
- **Branch dependency remains unresolved:** PR #46's base branch is `fix/healthcheck-hardening-v0616`, with recorded base/merge-base `ba5b7b1927f308685576dfc680dd04aeb1082c71`. Comparing the current PR #45 branch head with PR #46 shows the branches have diverged: PR #46 is 49 commits ahead and 26 commits behind, with that older merge base. Do not retarget, merge or deploy PR #46 until it is reconciled with the final accepted PR #45 head and retested.

### Failed operations and recovered work

- The first PR #46 push attempts had several distinct, now-accounted-for failures: runs [#1096](https://github.com/stelioswinters/curioid/actions/runs/47913873562) and [#1097](https://github.com/stelioswinters/curioid/actions/runs/47914147591) failed the release verifier because `duo.html` was missing CSP hash `sha256-HxIWXnAK3a+ojM3uJYS9bzS1C8Sa/BfYDW3rwtYuljc=`; run [#1098](https://github.com/stelioswinters/curioid/actions/runs/47914184721) failed the verifier with `ReferenceError: friend is not defined`; run [#1099](https://github.com/stelioswinters/curioid/actions/runs/47914254015) again failed on the missing CSP hash. Run [#1100](https://github.com/stelioswinters/curioid/actions/runs/47914567688) then exposed a different stale manifest value: `service-worker-current.js` expected `duo.html` digest `3db4f61a…`, while the candidate file actually hashed to `ecfec8ea…`.
- Recovered the stale manifest on the PR #46 branch only with commit [`dc76d11`](https://github.com/stelioswinters/curioid/commit/dc76d11ae8df666e1a55bf69ab1860ccc8983ab8), updating exactly the `duo.html` SHA-256 entry in `service-worker-current.js`. The next run [#1101](https://github.com/stelioswinters/curioid/actions/runs/47930418379) passed the release verifier and peer-auth tests but failed Chromium acceptance: the test expected the later player's guidance to use different wording, while both clients correctly displayed the same shared rule (“later alphabetically shares; earlier username pastes and initiates”).
- Corrected only that mistaken browser-test assertion in commit [`49ce69f`](https://github.com/stelioswinters/curioid/commit/49ce69fca17fe2aaa4b2d4233eeff87d7f84d196), requiring both clients to display identical valid guidance. Full Chromium acceptance then passed in run #1102. The invite UI and authentication implementation were not weakened.
- PR #43 (`diagnose/word-game-mount-failure`) remains open and stale, based on the v0.1.614-era main SHA. Its push and PR workflows [#827](https://github.com/stelioswinters/curioid/actions/runs/47838643117) and [#828](https://github.com/stelioswinters/curioid/actions/runs/47838655741) failed the release verifier because the offline worker expected `projects-category-operating-systems.js` hash `618daebb…` but the branch file hashed to `30f83bad…`; browser acceptance was skipped. The later v0.1.615 PR #44 already merged dictionary-loading repairs, so do not merge #43 wholesale; compare its remaining changes against current main before any selective reuse.
- Old PR #32 is 301 commits behind current main; PR #31 is 386 commits behind and is based on an old v0.1.593 release branch. Neither is safe to merge directly.

### Documentation PRs and next safe actions

- PR #47 (this handover) was merged on 2026-12-07 22:16:27 UTC as commit [`8b31c3f`](https://github.com/stelioswinters/curioid/commit/8b31c3fb43d20f41e771fa1288003d0e97d31a90). Its exact pre-merge head `25ba02c` passed both full push and PR acceptance workflows [#1107](https://github.com/stelioswinters/curioid/actions/runs/47931653042) and [#1108](https://github.com/stelioswinters/curioid/actions/runs/47931667765). The squash merge added `.github/DEVELOPMENT-HANDOVER.md` and updated the tracked-source inventory in `release-audit.json` from 104 to 105; it did not change application code or the website version. The merge triggered the GitHub Pages publish recorded above.
- PR #48 Cloudflare delivery runbook remains open. Its push/PR checks [#1092](https://github.com/stelioswinters/curioid/actions/runs/47912395841) and [#1093](https://github.com/stelioswinters/curioid/actions/runs/47912472815) both passed.

### Latest verified development batch — 2026-12-08

- PR #45 head is `68a2a4f517f1f18c9f97b3cbf788d91f24acdf18`. The latest push workflow #1111 and PR workflow #1112 both passed; both runs include real-browser Chromium acceptance. The production probe is skipped on this fix branch and remains a separate release gate.
- Health Check on this candidate reports **161 passes, 0 failures and 13 warnings**. The previous CURIOID home target-size warning has been resolved and guarded by a new browser assertion. The remaining warnings are environmental or advisory findings and remain visible.
- This batch is committed only on `fix/healthcheck-hardening-v0616`. `main` remains at `794a78e` and v0.1.615. No application deployment or version change was made.
- PR #46 remains stacked and divergent from PR #45 (49 ahead, 26 behind). No merge, rebase or retarget was attempted.
- No failed or in-progress workflow remains for the latest candidate SHA `68a2a4f`. Older failed runs on earlier candidate commits are superseded by the successful #1111/#1112 runs and remain in the failure history above.

- Next: keep PR #45 unmerged until an authorized, non-challenged browser/session or Cloudflare owner-side check can verify the production worker, manifest-pinned assets and response headers. Then finalize PR #45 and reconcile PR #46 against that accepted base (currently 26 commits behind) before rerunning its full tests. Do not merge the stacked DUO branch or infer production health from green source CI.

---

## Executive status

- GitHub `main` is at documentation-only commit [`64bf29c`](https://github.com/stelioswinters/curioid/commit/64bf29cb746e3d893d42205c102e13b929d926eb); application source markers remain **v0.1.615**.
- Public page retrievals disagree: `/curioid/` displayed v0.1.615, while `/curioid/index.html` displayed v0.1.614. The main-branch source markers are v0.1.615. The discrepancy may be path-specific edge caching, but is not confirmed; live worker bytes, asset hashes and response headers also remain unverified after Cloudflare challenged the GitHub Actions probe.
- Main verification #1116 passed overall, but its Health Check report recorded **3 failures and 14 warnings**. PR #45's exact-head workflows #1111 and #1112 both passed; its candidate Health Check recorded **161 passed, 0 failures and 13 warnings**. Do not describe v0.1.616 or v0.1.617 as deployed.
- Documentation-only PR #49 merged as `64bf29c` and triggered successful GitHub Pages deployment #449. No application-source changes or release-marker updates were deployed by that merge.
- This file is the canonical handover at `.github/DEVELOPMENT-HANDOVER.md`; it is currently being updated on a separate documentation branch to preserve the production release gate.

## Verified source history

| Item | Verified state |
|---|---|
| v0.1.614 | Commit [`0a0654986211`](https://github.com/stelioswinters/curioid/commit/0a06549862118e99aaef5020aa2577556e605045), 2026-12-07 13:45:53 UTC |
| v0.1.615 | Commit [`0c0babc7e8e2`](https://github.com/stelioswinters/curioid/commit/0c0babc7e8e2cde4281f6d8a4bd54060e20afca1), 2026-12-07 18:04:12 UTC |
| Relationship | GitHub compare reports v0.1.615 is exactly one commit ahead of v0.1.614, with no commits behind |
| Current source markers | `index.html` footer, `service-worker-current.js` release ID and `release-audit.json` all report v0.1.615 on `main` |
| DUO release PR | [PR #44](https://github.com/stelioswinters/curioid/pull/44), “Repair DUO sandbox loading, launch races and match-scoped P2P state”, merged 2026-12-07 18:04:13 UTC |

### What v0.1.615 contains

The merged release includes:
- Dictionary loading fixes for Word Fortune and Lexicon Tiles in opaque-origin sandboxed DUO frames, retaining SRI.
- Safer asynchronous DUO game launches, with mount failures propagated instead of silently creating a match.
- Match-scoped multiplayer packets, a versioned peer protocol and deterministic host/guest election to avoid simultaneous connection attempts.
- Safer catalogue diagnostics that do not alter persisted session/challenge state.
- Release identity and offline asset-integrity synchronization.
- Expanded Chromium acceptance coverage for online peer connection, game mounting, private-deal adapters, state synchronization and Chambers of Echoes Vocal Synth generation.

The PR explicitly notes that username-only matchmaking is not cryptographic peer authentication; that remains a separate security task.

## CI and test evidence

### v0.1.615

The associated GitHub Actions runs inspected were:
- [Verify CURIOID website release, run 932](https://github.com/stelioswinters/curioid/actions/runs/47886253870): completed successfully on **`main`**, push event, exact head SHA `0c0babc7e8e2cde4281f6d8a4bd54060e20afca1`.
- [Preserve CURIOID source snapshot, run 62](https://github.com/stelioswinters/curioid/actions/runs/47886253922): completed successfully on **`main`**; source archive creation and upload steps passed. This is a source backup, not a website deployment.
- [Verify CURIOID website release, run 933](https://github.com/stelioswinters/curioid/actions/runs/47888546688): completed successfully on `fix/healthcheck-hardening-v0616`, not on `main`; it checked the v0.1.615 base SHA associated with PR #45.

Run 932's main-branch verification reports:
- CI-helper syntax checks passed.
- DUO District Dash deterministic rules tests passed (22 tests, 0 failures).
- Release-hash reporting completed.
- The release contract/SRI/CSP/offline-cache verifier reported **620 checks passed**.
- Playwright/Chromium real-browser catalogue and offline acceptance passed.

**Correction to the initial recovery interpretation:** the main-branch run's live Pages probe was not skipped. Step 9 ran, but its log records an HTTP 403 response with `server=cloudflare` and `cf-mitigated=challenge`. The script then emitted: `CURIOID v0.1.615: LIVE DEPLOYMENT UNVERIFIED. Cloudflare challenged the GitHub Actions HTTP probe...`. It treats this known challenge as an explicit unverifiable state and exits without failing the overall CI job. Thus run 932 is green for source/browser verification, but it does **not** prove that v0.1.615 was delivered to production. Run 933's live probe was skipped because it ran on the PR branch.

The workflow at `.github/workflows/verify-curioid-release.yml` is read-only (`contents: read`) and verifies the site; it is not a Pages deployment workflow. The separate source-snapshot workflow only creates and uploads a source archive.

The checked-in `release-audit.json` on `main` reports 608 audit checks, 608 passed, 0 errors and 2 warnings. The CI release verifier's separate output reports 620 checks. These are different counters; neither is proof of production delivery.

### v0.1.616 candidate

[PR #45](https://github.com/stelioswinters/curioid/pull/45), “Repair CURIOID Health Check and release integrity (v0.1.616)”:
- **State:** open; not merged; not deployed.
- **Branch:** `fix/healthcheck-hardening-v0616`.
- **Initial verified head:** `ba5b7b1927f308685576dfc680dd04aeb1082c71`.
- **Latest development head:** `12dfd5a885a3814f21e5c6c6a4d7c71ad8bb3a38), 28 commits ahead and 0 behind `main`.
- **Earlier CI:** [run 47893823839](https://github.com/stelioswinters/curioid/actions/runs/47893823839) completed successfully for the initial PR head, before the later auto-update changes.
- Reported local-browser acceptance: Health Check 161 passed, 0 failures, 13 warnings; seven category bundles loaded; 61 projects registered; 46/46 offline assets cached; seven discovery controls clicked; six desktop Start menus checked; Doors98 layering and Chambers of Echoes workflows exercised; offline reload and seven offline category loads passed; zero first-party HTTP failures and zero uncaught page errors.
- The 13 warnings are deliberately retained and documented in the PR; they are not reported as failures.
- The candidate fixes Vocal Lexicon SRI pins, SHA-256/SHA-384 category descriptor parsing, the collection-sidebar width regression, Health Check browser acceptance and release hash reporting, then synchronizes the release markers and both offline manifests to v0.1.616.
- Run 978's live Pages probe was skipped because it ran on the PR branch, not `main`.
- **Production remains unverified:** delivered asset hashes and live edge headers are unverified, and the PR states that no production deployment was triggered.

### Automatic update follow-up (unverified candidate work)

Two additional commits are now on the same PR branch:
- [`b19746624d56`](https://github.com/stelioswinters/curioid/commit/b19746624d5644d9b5da5cee907ab28669221103): adds automatic idle-only updates and release-target-aware prompt claims.
- [`12dfd5a885a3`](https://github.com/stelioswinters/curioid/commit/12dfd5a885a3814f21e5c6c6a4d7c71ad8bb3a38): fixes the published-release HTML parser, advances an existing stale notice to the newest release, deduplicates the stale-release and service-worker notices, records activity before service-worker registration, and guards concurrent update discovery.

Intended behavior in the candidate:
- One visible notice for the newest release, even if several releases are discovered before activation.
- No click required for a normal update: attempt automatic activation after 12 seconds without user activity, only while online, visible, and with no open project windows/dialogs or active editing.
- If the page is busy, offline, hidden or another CURIOID tab prevents activation, keep the same notice and retry; a “Check now” fallback remains.
- Query the exact release from the waiting service worker. Update all registered CURIOID/HYPNOGRAFT shells through the existing coordinator.
- Preserve the service-worker guard that refuses activation while more than one scoped CURIOID tab is open. Do not remove this safety guard.

**Verification status:** the new changes are committed but not yet CI-verified. Runs [1028](https://github.com/stelioswinters/curioid/actions/runs/47900688084) and [1029](https://github.com/stelioswinters/curioid/actions/runs/47901063577) were still queued with no job records at the last inspection. The earlier green PR run applies only to the initial PR head, not these two commits. The runtime script has changed, so its homepage SRI and the service-worker manifest entry for `site-runtime-current.js` still need to be synchronized from the release hash report; do not merge or deploy until that release-integrity work and a full browser run pass.

**Do not merge PR #45 until the actual Pages publication path and a safe live verification method are established.** Neither the initial successful local CI nor the pending follow-up runs prove production readiness.

## Other open pull requests — preserve, do not merge wholesale

| PR | State and branch comparison | Recovery assessment |
|---|---|---|
| [#43 Diagnose the remaining DUO word-game mount failure](https://github.com/stelioswinters/curioid/pull/43) | Open; branch is 15 commits ahead and 1 behind main | Diverged. The comparison includes runtime changes across 10 files, not only test diagnostics. Later PR #44 addresses the opaque-origin dictionary loading and launch lifecycle. Reconcile individual changes before any reuse. |
| [#32 Repair CURIOID OS launches (v0.1.602)](https://github.com/stelioswinters/curioid/pull/32) | Open; 10 ahead and 301 behind main | Very old baseline. Do not merge as a whole; inspect only for unique fixes not already in current main. |
| [#31 Repair v0.1.593 UI, DUO catalogue and Doors98 popups](https://github.com/stelioswinters/curioid/pull/31) | Open; 3 ahead and 386 behind main | Very old baseline. Its historic goals include Start-menu/popup state, text wrapping and DUO icon navigation, but wholesale merge is unsafe. Verify any residual requirement against current main first. |

No reviews or inline review threads were recorded on PR #45 at the time of this inspection.

## Publication gap and limits of this inspection

- The latest public homepage crawl shows footer version **v0.1.615**, matching `main`. The earlier v0.1.614 observation is superseded; delivered worker/asset integrity remains unverified.
- This proves a version mismatch in the evidence available; it does **not** establish whether the cause is Pages deployment configuration, publication delay, CDN/edge caching or another hosting issue.
- The live verification script uses cache-busting requests and checks the homepage release marker, service-worker release identity, all nine active HTML documents, CSP, SRI and the root/HYPNOGRAFT SHA-256 asset manifests. The **main-branch v0.1.615 run actually exercised this probe** and received a Cloudflare 403 challenge; the script explicitly recorded production as unverified rather than treating the challenge as a pass.
- A direct `curl` attempt from the recovery runtime could not resolve the domain (DNS resolution failure in that runtime). The web page snapshot was accessible, but response headers and delivered asset bytes were not independently inspected in this session.
- The GitHub tools available for this inspection exposed repository branches, commits, PRs, files and workflow jobs, but not the Pages settings/deployment history needed to determine which source/ref currently publishes the custom domain.

## Safest next actions

1. Inspect the repository's GitHub Pages publishing source and latest Pages deployment/environment history. Establish whether the custom domain publishes from `main`, an artifact workflow or another source. Do not assume the verifier workflow deploys anything.
2. Determine why the observed public homepage still reports v0.1.614 while `main` is v0.1.615. Use an owner-authorized browser or hosting/edge-approved verification path; inspect the homepage, `service-worker-current.js`, release markers, runtime SRI and delivered manifest-pinned asset bytes.
3. Do not force a deployment, purge caches broadly, or merge v0.1.616 until the publication path is understood and the matching v0.1.615 release can be verified safely.
4. Once v0.1.615 is confirmed live, re-run the production verifier from an eligible `main`/release context or equivalent owner-approved path. Keep response-header, asset-hash and browser-cache checks distinct from local CI results.
5. Re-review PR #45 against the verified live baseline. If accepted, promote its complete release-integrity set atomically; never cherry-pick only the HTML version markers or only the service-worker hashes.
6. Reconcile the stale open PRs by inspecting individual unique changes against current main. Do not merge their divergent branches wholesale.
7. Preserve all browser-local user data. No recovery step should clear IndexedDB, saved projects, OS packages, Browser Vault artifacts or backups.

## Recovery-session actions

- Inspected repository, default branch, recent commits, branches, open PRs, comparisons, release files and relevant GitHub Actions job steps.
- Confirmed the repository/live version mismatch and the missing production-verification evidence.
- Did not alter production code, merge a PR, trigger a deployment, rewrite a branch or delete any branch.
- Created this handover record on separate branch `docs/recovery-handover-2026-12-07`. It is stored at `.github/DEVELOPMENT-HANDOVER.md`, outside the public file inventory, and is not merged into `main`.
- Confirmed the main v0.1.615 CI run 932's live probe result from the actual job log: Cloudflare HTTP 403 challenge; production remains unverified.
- Detected and corrected a recovery-document placement issue: the root-level Markdown file was counted as a 95th public file by the strict 94-file release verifier. Moved the document under `.github/` and removed the root-level file; no site assets or release metadata were changed.

## Continuation checkpoint — 2026-12-07 (v0.1.616 / v0.1.617)

This continuation supersedes the earlier "current release" statements above where newer candidate work is described. The historical v0.1.615 findings remain preserved for context.

### Current source and publication state

- GitHub `main` remains **v0.1.615**, commit `0c0babc7e8e2cde4281f6d8a4bd54060e20afca1`.
- The latest public homepage crawl displays **v0.1.615**, matching `main`; an earlier v0.1.614 snapshot is historical. No v0.1.616 or v0.1.617 candidate described below is deployed, and live worker/asset integrity remains unverified.
- The Pages/custom-domain probe is not considered verified: automated requests have met a Cloudflare challenge. No production deployment was triggered in this continuation.
- No user data, IndexedDB, localStorage, saved projects, OS packages, Browser Vault artifacts or backups were cleared or migrated.

### v0.1.616 repair candidate — PR #45

- PR: [#45 Repair CURIOID Health Check and release integrity](https://github.com/stelioswinters/curioid/pull/45).
- Branch: `fix/healthcheck-hardening-v0616`; base is `main`; it remains open, unmerged and undeployed.
- Fixes: stale Vocal Lexicon URL/SRI pins; Health Check support for valid SHA-256 and SHA-384 category descriptors; the Browse Collections width rule that caused a non-scrollable sidebar spill; browser acceptance now fails on Health Check failures; release hash reporter includes `health-check.js` and `vocal-lexicon.js`; root and HYPNOGRAFT manifests and nine HTML release markers synchronized.
- Full local-source Playwright acceptance passed in [run 47893823839](https://github.com/stelioswinters/curioid/actions/runs/47893823839): 161 Health Check passes, 0 failures, 13 warnings; all seven category bundles and 61 projects loaded; 46/46 offline assets cached; offline reload and seven offline categories passed; zero first-party request failures and zero uncaught page errors; zero layout spill and clipping candidates.
- Production delivery and response headers remain unverified. Do not equate local browser acceptance with deployment.

### v0.1.617 DUO identity candidate — PR #46

- PR: [#46 Harden DUO peer identity with session invite proof](https://github.com/stelioswinters/curioid/pull/46).
- Branch: `fix/duo-peer-identity-v0617`; based on PR #45's `fix/healthcheck-hardening-v0616` branch. It remains open and unmerged.
- The handover/update head is `073fcad5c73c2ca574efde4a406a34c8c5384264`. The most recent full code/browser acceptance run before the audit-only handover update is [run 47899429258](https://github.com/stelioswinters/curioid/actions/runs/47899429258), successful. A fresh workflow was queued for the final audit update as [run 47899749064](https://github.com/stelioswinters/curioid/actions/runs/47899749064); recheck its result before treating the exact final head as fully verified.
- Adds `duo-peer-auth.js`: 256-bit random per-username session invite secrets, mutual HMAC-SHA-256 proof, fresh 128-bit challenge nonces, and wire protocol 13. Peer IDs use the `duo-v17-` namespace. The shared secret is not placed in the URL or transmitted over PeerJS.
- The initiating player enters the invite code the receiver shares privately. Both sides authenticate possession of the invite before game/session control packets are processed. Outgoing game packets are also blocked pre-authentication.
- The handshake queues asynchronous WebCrypto operations per connection, handles exact duplicate proofs idempotently and drops its secret reference after mutual authentication. The pasted invite code is cleared from the UI on successful authentication.
- A pre-authentication packet-gate review found that `matchFinish` was processed before the old gate. The gate now executes before that handler; regression coverage explicitly checks that it precedes `matchFinish` and `launch`.
- CI includes 12 DUO peer-auth tests (randomness, session scope, memory fallback, mutual proof, no secret transmission, wrong-code/squatter rejection, replay rejection, malformed/outdated messages, pre-auth state, invalid acknowledgements, retry idempotency and pre-auth packet-gate ordering). Total Node regression coverage in the v0.1.617 audit is 34 across two test files.
- Full automated Playwright acceptance in run 47899429258 passed with the shared invite code supplied between two independent browser contexts. Existing PeerJS online role, match synchronization and private-deal mode mount checks completed. Health Check reported 162 passes, 0 failures and 13 warnings; first-party HTTP failures 0; uncaught page errors 0. Responsive checks from 320px to 1440px reported no horizontal overflow or single-letter text stacks.
- This is proof of possession of an invitation only. It is not account/real-world identity, anti-cheat or protection if the invite code is disclosed. Predictable PeerJS username squatting/denial-of-service is reduced only when the invite code is kept private; there is still no central username-reservation service.
- Physical two-device, TURN/relay, adverse-network and reconnect acceptance have **not** been performed. The live custom-domain delivery/edge probe is not verified. Do not deploy this candidate.

### Failed/incomplete operations accounted for

- Earlier v0.1.616 workflow attempts failed while discovering the exact stale root/nested offline digests and release-audit version fields; these were corrected before successful run 47893823839.
- Earlier v0.1.617 static runs failed on expected intermediate SRI/CSP, HTML/worker digest, release-audit count and pre-auth packet-order mismatches. Each was corrected in the candidate branch; the latest full code/browser run 47899429258 passed.
- A separate docs branch run originally failed because the root `DEVELOPMENT-HANDOVER.md` was counted in the public file inventory. The file was moved under `.github/`, outside the public site payload. The updated docs branch was queued for a fresh verifier run as 47899723751.
- No failed workflow has been silently treated as success. Historical failed runs remain in GitHub Actions; the latest relevant successful run is cited above, and the final post-audit run must still be checked.

### Next safe sequence

1. Confirm the final-head CI result for v0.1.617 run 47899749064 and the documentation branch run 47899723751.
2. Keep PR #45 and #46 unmerged until the Pages publication source, custom-domain mismatch and safe production verification path are understood.
3. Once PR #45 is accepted and merged, retarget PR #46 to `main` and rerun the complete workflow on the resulting merge base.
4. Before any production promotion, perform owner-authorized live verification of homepage release marker, root worker, nine HTML release markers, CSP/SRI and manifest-pinned asset bytes. Do not bypass Cloudflare or label a challenged probe as passed.
5. Before claiming DUO identity hardening is production-ready, perform physical two-device tests for initial invite, reconnect after reload, stale invite, invalid/replayed code, TURN relay/adverse networks, peer disconnect and match recovery.

This file is the canonical recovery/development handover. Keep it under `.github/` so it does not enter the public Pages payload. PR descriptions and branch audit metadata should link back to this file rather than creating duplicate handover documents.



---

## Recovery refresh — 2026-12-07 (Europe/Athens, 21:40)

This section supersedes earlier status statements in this file where branch heads, CI state, or release verification have changed. It is an audit addendum, not a release or deployment.

### Verified production baseline

- `main` is still **v0.1.615**, commit [`0c0babc7e8e2`](https://github.com/stelioswinters/curioid/commit/0c0babc7e8e2cde4281f6d8a4bd54060e20afca1), authored 2026-12-07 18:04:12 UTC. It follows the v0.1.614 release commit [`0a0654986211`](https://github.com/stelioswinters/curioid/commit/0a06549862118e99aaef5020aa2577556e605045).
- The public homepage at [stelioswinters.com/curioid](https://stelioswinters.com/curioid/) reports **v0.1.615**, agreeing with `main`. On `main`, `index.html`, `service-worker-current.js` and `release-audit.json` all report v0.1.615.
- GitHub's Cloudflare Pages status check for the v0.1.615 main commit completed successfully. The Pages check links to the deployment record in the Cloudflare dashboard. The repository verifier workflow is read-only (`contents: read`) and is not the deployment workflow.
- **Production asset delivery is not fully verified.** Main workflow [run 932](https://github.com/stelioswinters/curioid/actions/runs/47886253870) passed its overall job, but the live probe received HTTP 403 with `cf-mitigated=challenge`. It explicitly warned that live deployment was unverified. Therefore the homepage version and Pages check are confirmed, but the delivered root worker, manifest-pinned asset bytes and response headers are not independently confirmed. Do not equate the green workflow with an end-to-end live asset-integrity pass.
- The available GitHub connector rejects the repository Deployments API route, so the full Pages deployment history/source configuration could not be inspected through this session.

### Defects exposed by the v0.1.615 Health Check

The detailed log for run 932 records **3 Health Check failures** despite the workflow being green. The then-current browser test did not fail the job on the Health Check failure count. These were not silently treated as clean results:

1. **Sidebar horizontal spill:** `aside#sidebar.sidebar` measured 326px wide with `scrollWidth=349` and `clientWidth=325`; the collection panel extended beyond its available width. The document itself had no horizontal overflow and no text-clipping candidates were reported at 1365×900.
2. **Runtime/category map parser:** the Health Check expected seven category descriptors but parsed six. The category descriptor integrity parser only accepted `sha384-` even though a valid descriptor used SHA-256 integrity.
3. **Vocal Lexicon integrity:** the dynamically loaded `vocal-lexicon.js` had a SHA-256 URL/worker-manifest mismatch and a SHA-384 SRI mismatch.

The same run reported 13 warnings. In particular, its hosting-header diagnostic reported missing response-header protections (including Referrer-Policy, frame restrictions and Permissions-Policy). These need host-level verification/configuration; a page meta CSP is not a substitute for response-header-only controls such as `frame-ancestors`.

The measured main-thread sample was 44 local events with p75 presentation duration 360ms. This is a local test measurement, not field INP.

### Current v0.1.616 candidate — PR #45

- [PR #45](https://github.com/stelioswinters/curioid/pull/45) remains **open and unmerged**, branch `fix/healthcheck-hardening-v0616`, current head `12dfd5a885a3814f21e5c6c6a4d7c71ad8bb3a38`. It is 28 commits ahead and 0 behind `main`; GitHub currently reports it mergeable.
- The current patch directly addresses the three Health Check defects above: it constrains the Browse Collections panel to the sidebar width; accepts SHA-256 or SHA-384 descriptors and validates the corresponding digest; and corrects the runtime Vocal Lexicon loader pins. On v0.1.615 the loader URL used SHA-256 `f7bd0ac840205271cd6f0d966193fd9f19d9153022e0abebd887b356e61f7b9f` with stale SHA-384 SRI `sha384-C7D+ze0noxemj+0SlhxAQGOZhxWPhx4o882VPh4d9TVCnEKMqgVmaaV7mJOFH8RI`; the candidate uses URL SHA-256 `6097f9e868f353fc744737fc0fa3a845f8a48eb9c1e631579aff931e67922a34` and SRI `sha384-sLDAYac8KDWAI2ih+04o8+ODNppSKxcjeMjvtn1eW1TDAHo2Z5ewGXxQLK8fTSXE`, matching the existing `vocal-lexicon.js` entry in the service-worker SHA-256 manifest. The data file itself is not changed by PR #45.
- It also changes the browser acceptance script to assert that the completed Health Check has zero failures. This closes the test gap that allowed run 932 to pass while its Health Check reported three errors.
- The candidate homepage runtime preload and script URL both reference SHA-256 `85d561364a8ab3427108d0f7148bdb964665cf3ec00a946039cb16c131a5886e`; the candidate service-worker manifest entry for `site-runtime-current.js` contains the same digest. This source-level alignment is confirmed, but it does not replace a successful final-head verifier run.
- The candidate also contains automatic idle-only update coordination, release-target-aware prompt deduplication, and a service-worker message to report the exact waiting release. These changes are committed on the branch, not yet validated at its current head.
- The last two pushes to the current PR #45 head generated workflow runs [1028](https://github.com/stelioswinters/curioid/actions/runs/47900688084) and [1029](https://github.com/stelioswinters/curioid/actions/runs/47901063577). At this refresh both remained **queued**, with no job records available. The earlier successful candidate run predates the last two auto-update commits and cannot verify current head `12dfd5a`.
- **Do not merge or deploy PR #45 until a fresh run for this exact head completes**, including static release/SRI checks, real-browser/offline acceptance and the new zero-Health-Check-failures assertion. Investigate every newly exposed failure rather than weakening the assertion.

### Current DUO peer-identity candidate — PR #46

- [PR #46](https://github.com/stelioswinters/curioid/pull/46) remains open and unmerged. Its current head is `f30711dd19140ac1ab7adfb893a6d93ca08e05cb`; its base is PR #45's earlier commit `ba5b7b1927f308685576dfc680dd04aeb1082c71`.
- Comparison of its base branch with the current PR #45 head shows the peer-identity branch is **42 commits ahead and 2 commits behind** that base. Do not merge it against the stale base. After PR #45 has passed and is integrated, synchronize PR #46 to the accepted base and rerun the full suite.
- A previous full two-browser acceptance passed on older head `96c21ebccfcc9323edcb3aa2e44d2bcacfbd8f98` (run 1023). A later run on `073fcad5c73c2ca574efde4a406a34c8c5384264` ended in `startup_failure`, which is a runner startup failure, not a code-test result. The current head `f30711d` has no verified run in the current Actions history.
- The candidate adds invite-code proof-of-possession for DUO peers. This is not account identity or a central username reservation system. Physical two-device, TURN/relay, adverse-network and reconnect/recovery testing remain outstanding. Keep it unmerged and undeployed.

### Other PRs and interrupted work

- [PR #43](https://github.com/stelioswinters/curioid/pull/43) remains open and diverged (15 commits ahead, 1 behind `main`). It overlaps DUO/runtime release files. The later merged [PR #44](https://github.com/stelioswinters/curioid/pull/44) already includes the v0.1.615 sandboxed word-game loading repair. Do not merge #43 wholesale; inspect only unique changes against current `main`.
- [PR #47](https://github.com/stelioswinters/curioid/pull/47) is the docs-only handover PR. This refresh is committed on its documentation branch. The current PR reports mergeable, but its latest head should receive a fresh verifier result before merging. Keep the handover under `.github/` so it does not enter the public Pages payload.
- Older PRs #31 and #32 remain stale relative to current `main`; do not merge them wholesale. Numerous older audit, release, feature and fix branches remain in the repository. No branch cleanup was performed.
- The interrupted session did not leave a production deployment half-triggered in the verified evidence. No code change from PR #45, #46 or #43 was merged or deployed during this recovery refresh.

### Safest continuation from this checkpoint

1. Wait for the already queued PR #45 runs to resolve; do not create another duplicate run while they remain queued. If they remain stuck, inspect the Actions service/runner status before retrying. Require a completed run on exact head `12dfd5a`.
2. If PR #45 fails, use the failing job logs and repair the actual cause on the same candidate branch; rerun the exact-head verifier. Do not update release markers or hashes manually without regenerating and verifying all dependent SRI/offline manifests.
3. Once PR #45 passes and is merged, update PR #46 onto the resulting `main` head, then require a fresh exact-head CI and browser run. Complete two-device and relay/reconnect testing before promotion.
4. Establish an owner-authorized live verification path that is not blocked by the Cloudflare challenge. Verify the homepage, service worker, all page release markers, CSP/SRI and manifest-pinned asset bytes. Resolve the hosting response-header warnings through the actual hosting configuration.
5. Preserve browser-local user data. Do not clear IndexedDB, localStorage, saved projects, OS packages, Browser Vault artifacts or backups as part of release recovery.

### Actions taken in this refresh

- Re-inspected the current main commit, branch heads, PR metadata/diffs, source release markers and recent Actions runs.
- Read the v0.1.615 Health Check failure details from the actual workflow job log.
- Checked the PR #45 source changes and confirmed its current runtime preload/SRI and service-worker runtime digest agree at source level.
- Updated this handover addendum on the docs branch only.
- **No production source files changed; no PR was merged; no deployment, cache purge or branch deletion was triggered.**


---

## Development continuation — 2026-12-07 (after exact-head CI recovery)

This entry supersedes the earlier PR #45 and PR #47 test-status statements above where newer commits or runs are described.

### PR #45 — v0.1.616 SRI failure recovered in source, verification still pending

- The final pre-repair PR #45 head was `12dfd5a885a3814f21e5c6c6a4d7c71ad8bb3a38`.
- Its push run [#1029](https://github.com/stelioswinters/curioid/actions/runs/47901063577) and pull-request run [#1030](https://github.com/stelioswinters/curioid/actions/runs/47902914355) both failed at the static release verifier. The actual error was: `index.html: SRI mismatch site-runtime-current.js`; the verifier reported actual SHA-256 SRI `sha256-hfsO3zNLNjSzgBooySciI8pxfQK6YvHoNogxWm014Ls=`.
- The discrepancy was a stale release pin, not a Playwright failure. The runtime bytes had changed while the homepage and root worker still referred to the previous runtime hash.
- Corrective commit [`9f06cafe7b6a`](https://github.com/stelioswinters/curioid/commit/9f06cafe7b6a2b6db660b78a88b11151fa743866) atomically synchronized the two runtime references in `index.html` and the `site-runtime-current.js` entry in `service-worker-current.js` to SHA-256 `85fb0edf334b3634b3801a28c9272223ca717d02ba62f1e83688315a6d35e0bb`; the homepage SRI is `sha256-hfsO3zNLNjSzgBooySciI8pxfQK6YvHoNogxWm014Ls=`.
- Follow-up commit [`0c96d0a3361e`](https://github.com/stelioswinters/curioid/commit/0c96d0a3361e1694533156f366ddd46d498e3dc1) documents the three-way invariant next to the homepage runtime references.
- The current PR #45 branch head is **`0c96d0a3361e1694533156f366ddd46d498e3dc1`**. Source inspection confirms both homepage URL pins, both homepage SRI pins and the root worker SHA-256 entry agree. The Cloudflare Pages preview check for this commit passed.
- **The exact-head release-verifier workflow has not been observed for `0c96d0a`.** There are no Actions runs returned for this exact SHA; the Cloudflare Pages check is not a substitute for the release verifier. Playwright, the new zero-Health-Check-failures assertion and offline acceptance therefore remain unverified on this commit. PR #45 stays open and undeployed.

### PR #47 — documentation inventory check reconciled

- The handover is tracked under `.github/`, so it is excluded from the public 94-file Pages inventory but included in Git's tracked source inventory.
- Runs [#1031](https://github.com/stelioswinters/curioid/actions/runs/47903378016) and [#1032](https://github.com/stelioswinters/curioid/actions/runs/47903918244) failed the release verifier because `release-audit.json` still declared 104 tracked source files after the handover file made the total 105.
- Docs-branch commits [`0ecc30399d49`](https://github.com/stelioswinters/curioid/commit/0ecc30399d49ca118d821b5415bce3f90b9ca952) and [`2fbde502e646`](https://github.com/stelioswinters/curioid/commit/2fbde502e646d59fc4e0e5e41f8f336c018252c5) corrected `metrics.full_source_files` and `metrics.current_ci_inventory.tracked_files` to 105. The public file count remains 94 and the JavaScript inventory is unchanged.
- The current docs branch head is **`2fbde502e646d59fc4e0e5e41f8f336c018252c5`**. GitHub compare reports only the handover file and the two inventory-count changes against `main`; no site runtime assets are changed by this PR.
- The latest exact-head Actions result for `2fbde502` is not present. The older failure runs predate the inventory correction; do not call the corrected docs branch verifier-passed until a new result is recorded.

### Additional static review finding — update prompt ownership

A read-only review of the automatic update coordinator introduced in PR #45 found a further risk that must be tested before treating automatic updates as complete:

- `claimUpdatePrompt` stores only the target release string in `CURIOID_UPDATE_PROMPT_KEY`. It does not record an owner, expiry or claim timestamp, and the dismissal path removes the visual banner without clearing the stored claim.
- If the tab that claimed the banner closes or crashes while an experience is still open, the stored claim can outlive that tab. A later tab may be denied the update notice even though the claimant no longer exists. The automatic updater may still proceed once its idle gates clear, but the notice/claim coordination can become inconsistent.
- When Web Locks are unavailable, the code falls back to a synchronous localStorage read/modify/read sequence without a cross-tab lock. This needs concurrency coverage rather than an assumption that all browsers serialize the whole claim transaction.
- This is a **static risk, not a reproduced browser failure**. Do not silently describe it as fixed. Before PR #45 is accepted, add an owner/expiry or equivalent recoverable claim protocol, release the claim on dismissal/pagehide, and test closed-owner recovery plus simultaneous-tab claims. Preserve the existing no-update-while-active-projects/dialogs gate and the service-worker multi-tab activation guard.

### Outstanding runs and exact verification gates

- Run [#1028](https://github.com/stelioswinters/curioid/actions/runs/47900688084) is still queued on the older PR #45 commit `b19746624d56`; it cannot validate the current PR head.
- Run [#1024](https://github.com/stelioswinters/curioid/actions/runs/47899723751) is still queued on an older docs commit; it cannot validate the current docs head.
- Runs #1025–#1027 were runner startup failures. The #1029/#1030 and #1031/#1032 failures above are actual verifier failures, not startup failures.
- A local clone/test attempt from the current execution environment failed because it could not resolve GitHub. No local Node/Playwright test pass is claimed by this continuation.

### Safest next actions

1. Obtain a fresh full release-verifier run for exact PR #45 head `0c96d0a`. If Actions does not trigger on the latest push, use an owner-authorized workflow retry/dispatch path that checks out this exact commit; do not treat the Cloudflare Pages check as equivalent.
2. After the SRI gate passes, require Playwright/Chromium acceptance with zero Health Check failures, all category bundles and offline caches loaded, zero first-party request failures and zero uncaught errors.
3. Address the update-prompt ownership/expiry issue with focused concurrent-tab and stale-owner regression tests before merging PR #45.
4. Obtain a new exact-head verifier result for PR #47 head `2fbde502`. It should validate the private documentation file count without changing the public Pages inventory.
5. Keep PR #46 unmerged until #45 is accepted; then synchronize it to the resulting main commit and rerun all peer-auth tests plus physical two-device/relay/reconnect acceptance.
6. Do not merge or deploy either candidate until these gates pass. Preserve all browser-local user data.

### Actions taken in this continuation

- Verified the actual PR #45 final-head SRI failure from its CI job logs.
- Committed the runtime digest/SRI/offline-manifest correction on the PR #45 branch; re-fetched all three references and confirmed source-level agreement.
- Reconciled the handover's tracked-source count in the docs-branch release audit (105 tracked files, 94 public files).
- Added this continuation entry to the handover.
- **No release PR was merged, no production deployment was triggered, no cache was purged, and no browser-local data was changed.**


---

## Latest Actions evidence — 2026-12-07

### PR #45: second dependent digest correction

- The verifier run [#1035](https://github.com/stelioswinters/curioid/actions/runs/47904550934) tested commit `9f06cafe7b6a2b6db660b78a88b11151fa743866` and failed at the offline worker manifest check. The homepage's new comment changed the raw `index.html` digest, while the worker still expected the old `7f9ca584...` digest. The runner reported the actual homepage SHA-256 as `62fb18c3122eab6e0fa003337d5f2d1eb88231e0cc8e0c6e5ba1e2fa87aa2ebc`.
- Commit [`245f64935646`](https://github.com/stelioswinters/curioid/commit/245f64935646d0b551a1a9ed8345bbb5b73fd498) corrected only the `index.html` entry in `service-worker-current.js` to that reported digest.
- The current PR #45 branch head is now **`245f64935646d0b551a1a9ed8345bbb5b73fd498`**. Source inspection confirms the homepage's two runtime URL pins and two runtime SRI attributes match the runtime SHA-256, the worker runtime entry matches the same runtime SHA-256, and the worker homepage entry matches the runner-reported document digest.
- The Cloudflare Pages preview check for `245f649` is separate from the release verifier. **There is still no Actions release-verifier result for exact head `245f649`.** PR #45 remains open, unmerged and undeployed.

### PR #47: corrected documentation-inventory run completed

- Exact docs branch commit `2fbde502e646d59fc4e0e5e41f8f336c018252c5` passed [workflow run #1036](https://github.com/stelioswinters/curioid/actions/runs/47904817446), including release static verification and Chromium browser acceptance.
- That run checked the 105-file tracked-source inventory and completed the real-browser catalogue/offline tests. It reported seven category bundles loaded, 61 projects registered, 46/46 expected offline assets cached, seven offline categories, offline reload passed, zero first-party HTTP failures, zero uncaught page errors, and no single-letter stacks at the tested responsive widths.
- Important qualification: the run's source baseline was **main v0.1.615**, not the v0.1.616 candidate. Its Health Check reported **158 passes, 13 warnings and 3 failures**: the sidebar overflow, the six-of-seven category descriptor parser, and the Vocal Lexicon URL/SRI mismatch described above. The workflow still passed because the v0.1.615 browser test did not yet assert zero Health Check failures. PR #45 adds that assertion; its candidate must prove those three rows are fixed on its own exact head.
- The handover was subsequently updated in commit [`8b238a130d00`](https://github.com/stelioswinters/curioid/commit/8b238a130d006af8db3dd03a1141a88acd23ea99), so run #1036 is evidence for the inventory correction and its browser suite, **not** a test of that later documentation-only commit. The tracked/public inventory remains 105/94; no public asset is introduced.

### Remaining release blockers

1. PR #45 exact head `245f649` still needs the full static verifier and Chromium browser workflow. Require its new Health Check assertion to report zero failures, not just a successful overall job.
2. The static update-prompt ownership/expiry issue recorded above is still unmodified and needs focused recovery/concurrency tests before PR #45 is accepted.
3. PR #47's latest documentation-only head `8b238a130d00` has not received an exact-head workflow result. The preceding `2fbde502` commit did pass run #1036.
4. Production live asset/header verification remains blocked by the Cloudflare challenge. No Pages preview result proves the delivered custom-domain worker or asset bytes.

No release was merged or deployed during this continuation.


---

## Latest verified development batch — 2026-12-07 (v0.1.616 candidate)

### PR #45 current head and full acceptance

- Current PR #45 branch head: **`09630c488650c12efe609384769f6959d17bd1bc`**.
- The previous head `245f64935646d0b551a1a9ed8345bbb5b73fd498` failed runs [#1040](https://github.com/stelioswinters/curioid/actions/runs/47905174255) and [#1043](https://github.com/stelioswinters/curioid/actions/runs/47905502922) because the worker's `index.html` digest still reflected the pre-comment homepage. The verifier reported the current homepage digest as `182978f9e17167f9b88d269c743f8758eab289dfe2cb38c39da9cdf7df17c960`.
- Commit [`09630c488650`](https://github.com/stelioswinters/curioid/commit/09630c488650c12efe609384769f6959d17bd1bc) synchronized the root worker's `index.html` digest to the verifier-reported current bytes. The two runtime URL pins and two homepage runtime SRI attributes still match runtime SHA-256 `85fb0edf334b3634b3801a28c9272223ca717d02ba62f1e83688315a6d35e0bb`; the worker runtime pin matches the same value.
- Exact-head push workflow [#1046](https://github.com/stelioswinters/curioid/actions/runs/47905779201) completed **successfully**. All steps passed: CI helper syntax, District Dash deterministic tests, release/SRI/CSP/offline verifier, Playwright/Chromium installation, and real-browser catalogue/offline acceptance. The live Pages probe was intentionally skipped because this was a PR branch.
- The workflow's Health Check reported **161 passes, 13 warnings, 0 failures**; `failedRows=[]`. This directly verifies the three v0.1.615 Health Check errors were corrected in the v0.1.616 candidate.
- Browser acceptance: all seven category bundles loaded; 61 projects registered; 46/46 expected assets cached; seven discovery categories and seven discovery controls exercised; Doors98 Start/taskbar/popups and Chambers of Echoes workflows checked; offline reload and seven offline categories passed; viewport checks included 320px and 390px with zero single-letter stacks; first-party HTTP failures 0; uncaught page errors 0.
- The pull-request event run [#1045](https://github.com/stelioswinters/curioid/actions/runs/47905726425) was still in progress at the last inspection for this same head. The successful push-triggered run #1046 is a full exact-commit result, but continue to monitor the PR event result rather than assuming it completed.
- PR #45 remains open, unmerged and undeployed. The static update-prompt ownership/expiry issue recorded earlier is still an unresolved review item.

### Remaining Health Check warnings (not failures)

The 13 warnings remain visible and should be prioritized separately rather than hidden:

- **Hosting response security headers:** the diagnostic environment did not return Referrer-Policy, frame restrictions, Permissions-Policy, or X-Permitted-Cross-Domain-Policies. The repository's Cloudflare note describes these as owner-side Cloudflare configuration; this requires a verified zone/rule inspection and is not proven fixed by the local Playwright run.
- **Worker pre-cache diagnostic inconsistency:** Health Check reports `Critical project asset pre-cache` warning because the current worker diagnostic did not return a successful pre-cache response. The same browser run's independent offline test verified 46/46 expected assets cached, offline reload passed, and all seven offline categories loaded. Diagnose the command/response timing or ownership path; do not label the site's offline shell as broken or the warning as resolved yet.
- **Performance:** 7 long tasks (longest 227ms; 1,372ms sampled total), 16 long animation frames (1,029ms total blocking; longest 242ms). These are local test measurements, not field performance data.
- **Touch target candidate:** the CURIOID home target measured 61×17 CSS px. Verify touch spacing/usability before treating it as a WCAG failure.
- **Backup recoverability:** no `.curioidbackup` artifact was registered in Browser Vault during the test; this is a reminder/warning, not evidence that user backups were deleted.
- Other warnings include static HTML/JS sink inventory (not a vulnerability verdict), browser refusal of persistent-storage protection, and no usable WebGPU adapter in the test browser.

### PR #47 documentation verification

- Current documentation branch head: **`718fadd79bc4aff4b9ee504f842f85546476bd07`**.
- Pull-request run [#1042](https://github.com/stelioswinters/curioid/actions/runs/47905496836) completed successfully on that exact head, including release static verification and browser acceptance. Run #1044 (push event on the same head) was still running at the last inspection.
- Audit inventory remains consistent: 105 tracked files, 94 public files; the handover remains under `.github/` and is not a public website asset.

### Safe next roadmap batch

1. Investigate the Health Check worker-precache warning against the successful 46/46 browser pre-cache evidence. Verify which current worker is selected, why the command receives no response, and whether the warning is a real race/availability issue or a diagnostic false positive. Add a focused regression check before changing it.
2. Resolve the update-prompt claim-owner/expiry risk already recorded above; retain the idle-only update rule, service-worker multi-tab guard and local-data preservation.
3. Reconcile PR #46's stale base with the accepted v0.1.616 code, then rerun the latest peer-auth/browser suite. Physical two-device, TURN/relay, adverse-network and reconnect tests are still required.
4. Address Cloudflare response-header warnings only through the verified owner-side Cloudflare configuration path. The current automated probe does not establish production delivery.
5. Keep all release candidates unmerged and undeployed until the remaining review gates and exact PR checks are complete.

### Actions taken in this batch

- Synchronized the exact runtime/SRI/offline worker hashes after two CI-discovered dependent-digest failures.
- Verified full exact-head push workflow #1046 and the Health Check's zero-failure result.
- Recorded the remaining warning evidence and refreshed this handover.
- **No release PR was merged, no production deployment or cache purge was triggered, and no browser-local user data was changed.**


---

## Latest continuation — 2026-12-07 (PR #45 update-lease batch)

### Current repository and release state

- `main` remains **v0.1.615**, commit `0c0babc7e8e2cde4281f6d8a4bd54060e20afca1`. No release changes from this continuation have been merged.
- PR #45 remains open, unmerged and undeployed at exact head **`275d143d2f22b0f53c8a008fa75fad8638c7ec9d`**.
- PR #47 remains open, documentation-only. Its current docs branch head before this update was `747bbfc1927f095c947b368dfe5cdcebcf4bf125`.
- Tracked/public inventory remains 105/94, with this handover under `.github/`.
- PR #46 remains open on head `f30711dd19140ac1ab7adfb893a6d93ca08e05cb`, based on the older PR #45 commit `ba5b7b1927f308685576dfc680dd04aeb1082c71`. It must be synchronized to the accepted `main` head and fully retested after PR #45 is accepted.

### Verified PR #45 work

1. **Health Check defect fixes:** sidebar Browse Collections sizing, SHA-256/SHA-384 category descriptor parsing, Vocal Lexicon URL/SRI pins, and a browser-test assertion requiring zero Health Check failures.
2. **Offline pre-cache warning:** offline category smoke now skips a network pre-cache request when offline, and online Health Check must verify all expected precache assets. Exact head `aa173dec4aa0eb7d1da05dd91c219bfa1cd95898` passed #1055/#1056; Health Check 160 passes, 14 warnings, 0 failures, online pre-cache 46/46.
3. **Deterministic Go Fish browser scenario:** exact head `c6adb9301f22fce72cfc5d5686e4eabaef2275a4` replaces a random-deal assumption with a valid 52-card host state and role-2 private guest projection. No game rules or game source changed. Push/PR workflows #1057/#1058 passed.
4. **Update prompt lease:** commits `08c87ebe`, `0eeb57ab`, `11c748a0`, `f422b3fe`, and `d5dcffaa` add a recoverable per-tab lease (45-second expiry, 15-second renewal), owner verification, Web Locks plus jittered storage fallback, dismissal/pagehide release, expiry takeover and claim-loss notification. The browser test covers competing tabs, dismissal, expiry, concurrent claims (one winner), and closing the owner tab.
5. **BFCache lifecycle:** commits `697a49e1` and `d4bb8823` stop lease renewal while a page is frozen, revalidate on `pageshow`, and resume stale-release update retries.

### Latest exact-head CI

- Exact PR #45 head **`275d143d2f22b0f53c8a008fa75fad8638c7ec9d`** passed push workflow [#1085](https://github.com/stelioswinters/curioid/actions/runs/47911165530). Static release/SRI/CSP/offline checks and full Chromium browser acceptance passed. The live Pages probe was intentionally skipped on the PR branch.
- Health Check on #1085: **161 passes, 13 warnings, 0 failures**; `failedRows=[]`. Browser acceptance reported seven category bundles, 61 projects, pre-cache 46/46 `ok:true`, offline reload passed, seven offline categories, zero first-party request failures, zero uncaught page errors, and zero single-letter text stacks at the tested viewport sizes. The newly added lease assertions ran as part of this browser test; an assertion failure would fail the job.
- Matching PR-event workflow [#1086](https://github.com/stelioswinters/curioid/actions/runs/47911186134) had passed static checks but remained in Chromium setup at the last status refresh. Its browser acceptance is **pending**; do not describe both triggers as green until #1086 completes.
- Production delivery remains unverified because automated probes hit the Cloudflare challenge. No v0.1.616 or v0.1.617 deployment is established.

### Failed intermediate operations accounted for

- #1045: Go Fish browser test failed on a random-deal assumption; fixed with the deterministic fixture on `c6adb930`, then #1057/#1058 passed.
- #1073/#1074: first prompt-lease digest update failed the runtime SRI check because the manual digest did not match actual bytes.
- #1075/#1076: the follow-up worker homepage digest was stale after a homepage change.
- #1079/#1080 and #1081/#1082: BFCache runtime change invalidated prior homepage SRI; corrected from CI's actual SHA-256/SRI report.
- #1083/#1084: runtime SRI change also changed homepage bytes, requiring a new service-worker homepage cache digest.
- #1085 on exact head `275d143d` passed after those dependent hashes were synchronized. No intermediate failed workflow was treated as a successful verification.

### Remaining warnings and next steps

- 13 Health Check warnings remain, primarily missing owner-side response headers (Referrer-Policy, frame restrictions/frame-ancestors, Permissions-Policy and X-Permitted-Cross-Domain-Policies), plus local performance/target-size/diagnostic observations. These are warnings, not Health Check failures. A meta CSP does not replace response-header-only controls.
- Wait for exact-head PR workflow #1086. If it passes, PR #45 has both push and PR full-workflow evidence at the same head, but remains unmerged until review and production-verification path are clear.
- After PR #45 is accepted, retarget PR #46 to the resulting main head and rerun full peer-auth tests. Physical two-device, TURN/relay, adverse-network and reconnect tests remain necessary.
- Do not merge or deploy either candidate solely on CI. Production asset and header verification remains blocked by the automated Cloudflare challenge.

### Actions taken in this continuation

- Re-inspected the current main, PRs, branch heads and exact-head workflow state.
- Completed the lease ownership/BFCache implementation and tests on PR #45.
- Synchronized the homepage runtime SRI and offline worker digests using the actual CI hash report.
- Verified full push workflow #1085 and refreshed this handover.
- **No release PR was merged, no deployment/cache purge was triggered, no branch was deleted, and no browser-local user data was changed.**


### Final PR-event verification update — 2026-12-07

- The matching PR-triggered workflow [#1086](https://github.com/stelioswinters/curioid/actions/runs/47911186134) has now completed successfully on the same exact head `275d143d2f22b0f53c8a008fa75fad8638c7ec9d` as push workflow #1085.
- Both push and PR workflows passed the full sequence: CI helper syntax, deterministic DUO rules, release/SRI/CSP/offline verifier, Playwright/Chromium setup and real-browser catalogue/offline acceptance. Both skipped the live Pages probe because the commit is on the PR branch.
- PR #45 therefore has two successful full-workflow results on the exact current head. It remains open and unmerged; the production release is still v0.1.615 and no deployment is claimed.
- The previous “PR workflow pending” status in this handover entry is superseded by this completion. There is no outstanding #1086 operation.


---

## Cloudflare runbook refresh — 2026-12-07

- Opened documentation-only [PR #48](https://github.com/stelioswinters/curioid/pull/48), branch docs/cloudflare-delivery-runbook-refresh-2026-12-07, exact head baf4b2d3d9f1effcde259c337304b27fd53d0319.
- Updated .github/CLOUDFLARE-SECURITY-HEADERS.md: removed stale v0.1.601 assertions, recorded v0.1.615 as the current main/live homepage baseline and v0.1.616 as an open, CI-verified but undeployed candidate, distinguished current Cloudflare 403 challenge evidence from historical edge-transformation reports, and made the production verification checklist version-neutral.
- The runbook reiterates that response-header rules are owner-side Cloudflare configuration; no root _headers, wrangler.toml, CNAME or _redirects file provides that configuration in this repository. No Cloudflare account connection was available; no zone rules, DNS, cache rules or site settings were changed.
- Run [#1092](https://github.com/stelioswinters/curioid/actions/runs/47912395841) passed the full push workflow, including static release and Chromium browser acceptance. Matching PR run [#1093](https://github.com/stelioswinters/curioid/actions/runs/47912472815) had passed static checks but remained in Chromium installation at the last inspection. PR #48 remains open; do not describe both triggers as complete until #1093 finishes.
- The latest handover version was also tested: PR #47's PR-event run [#1090](https://github.com/stelioswinters/curioid/actions/runs/47912196107) passed the full workflow on handover head cd52aaf4a4eecc9d10a9ed4f413e3c0309618a16. Its push-triggered run #1089 was still in Chromium setup at last inspection.
- Cloudflare's current documentation confirms Response Header Transform Rules can add, set or remove response headers, but such rules must be scoped to avoid breaking Challenge Pages; custom Skip rules can skip specific WAF/Super Bot Fight Mode phases but cannot bypass Bot Fight Mode itself. The runbook retains the rule to inspect Security Events and identify the specific challenge source before creating a narrow exception. No blanket allow or broad security bypass is recommended.
- **No release PR was merged, no deployment/cache purge was triggered, and no browser-local user data was changed.**

## Latest continuation — 2026-12-08 (post-recovery verification)

### Completed operations and exact-head checks

- Documentation branch HEAD before this update: `9392b3a82af4f5b8cf0dd782a07849358e98f728`.
- Push workflow [#1118](https://github.com/stelioswinters/curioid/actions/runs/47981971756) and pull-request workflow [#1119](https://github.com/stelioswinters/curioid/actions/runs/47982013857) both completed with **success** on that exact HEAD.
- Both runs passed CI-helper syntax checks, deterministic DUO District Dash tests, release hash reporting, static release/SRI/CSP/offline verification, and real Chromium catalogue/offline acceptance.
- The live Pages probe was **skipped** on this documentation branch because the custom-domain probe is Cloudflare-challenged. It is not a production verification result.
- No operation from these two workflows remains running or failed. The skipped live probe remains an external verification blocker, not an unfinished CI job.

### Current source and candidate gates

- `main` remains documentation-only commit `64bf29cb746e3d893d42205c102e13b929d926eb`; application release markers and the root worker remain **v0.1.615**.
- Main verification [#1116](https://github.com/stelioswinters/curioid/actions/runs/47981222881) completed successfully overall, but its captured Health Check was **157 passes, 3 failures and 14 warnings**. The failures were the layout spill candidate, six-of-seven category-descriptor parse, and Vocal Lexicon URL/SRI mismatch; the critical pre-cache diagnostic also warned. These findings remain real on main.
- PR #45 remains open at exact HEAD `68a2a4f517f1f18c9f97b3cbf788d91f24acdf18`. Push [#1111](https://github.com/stelioswinters/curioid/actions/runs/47980422980) and PR [#1112](https://github.com/stelioswinters/curioid/actions/runs/47980430988) both passed. Its Health Check recorded **161 passes, 0 failures and 13 warnings**, with 46/46 expected offline assets cached.
- PR #45 is 52 commits ahead and 3 behind main, with merge base `0c0babc7e8e2cde4281f6d8a4bd54060e20afca1`. The three main-only commits add/update only this handover and `release-audit.json`. The candidate audit is correctly v0.1.616 but still reports 104 tracked/full-source files, while main reports 105; reconcile the inventory without overwriting the candidate release identity before merging.
- PR #46 remains stacked on PR #45. Keep it separate until the v0.1.616 candidate is integrated and its updated base has fresh full checks. Two-device, relay/TURN, reconnect and adverse-network acceptance remain unverified.

### Next safe work

1. Reconcile PR #45 with the three main-only documentation/audit commits, preserving v0.1.616 identity and correcting the tracked-file inventory, then require fresh push and PR workflows on the exact new head.
2. Keep all release PRs unmerged and undeployed while the public `/curioid/` versus `/curioid/index.html` version discrepancy and production worker/asset delivery remain unverified through the Cloudflare challenge.
3. Continue DUO authentication review and deterministic browser/network-failure tests; defer branch retargeting until PR #45 is accepted.

**No application release, production deployment, cache purge, or browser-local user-data operation was performed in this continuation.**


## Live publication and repository reconciliation — 2026-12-08

- Canonical public source: CURIOID v0.1.620, uploaded to GitHub `main` at commit `d3bdbf2eee3b5086c6a1f8919d343aa8d91832d2`.
- GitHub Pages Actions run `48065827558` completed build and deployment successfully. Its downloadable artifact was inspected: all 96 deployable source files match the v0.1.620 source tree byte-for-byte, with one additional Jekyll-generated stylesheet.
- An independent extraction of `https://stelioswinters.com/curioid/` still returned the v0.1.617 release history. This does not prove that the Pages deployment is wrong; it establishes that custom-domain delivery/caching still requires verification. Do not report the custom domain as v0.1.620 until its HTML, root service worker, referenced asset bytes, response headers and cache behavior are inspected through a normal browser/origin path.
- The original GitHub web upload omitted hidden `.github/` content and `.gitignore`. Backup branch `backup/main-before-live-audit-2026-12-08` preserves the uploaded head. Branch `audit/live-v0.1.620-reconciliation` restores the source verification workflow, release verifier, regression suites, source backup workflow, security documentation and a safer manual-only Actions cleanup workflow.
- The restored cleanup workflow requires the exact phrase `DELETE COMPLETED RUNS OLDER THAN 30 DAYS`, selects only completed runs older than 30 days, validates numeric IDs and fails visibly on deletion errors. It has no scheduled trigger.
- Current local source results: 59/59 Node tests, 80/80 JavaScript-family syntax checks, 654/654 static release checks. Real Chromium/browser and physical-device acceptance remain outstanding until the restored GitHub workflow and external tests complete.
- Homepage release history is now aligned with the v0.1.620 footer/tagline. The root service-worker expected SHA-256 for `index.html` was updated to match the changed page.


## Runtime prefetch integrity fix — 2026-12-08

A real Chromium Health Check found that `SHARED_PREFETCH_ASSETS` in `site-runtime-current.js` still pinned an old SHA-256 for `projects-styles.css`. The loader's `PROJECT_STYLES_SHA256`, its SRI value, and the root service-worker manifest all matched the actual CSS bytes; only the separate shared-prefetch entry was stale. Updated the prefetch entry, recalculated the runtime SHA-256/SHA-384 pins in both homepage preload/script tags, and recalculated the homepage SHA-256 in the root offline manifest using the GitHub Actions release-digest report. Static verification was expanded to compare both shared runtime prefetch entries (`projects-core.js` and `projects-styles.css`) directly against the service-worker manifest. The homepage layout test now includes an equivalent regression. The corrected candidate must complete Chromium acceptance before it is merged to main.


---

## Latest continuation — 2026-12-10 (combined release recovery and acceptance)

This entry supersedes the earlier December 8 statements that the latest candidate still required Chromium acceptance. Those statements remain historical for their respective commits; the new exact-head evidence below is authoritative for the combined candidate.

### Combined source and branch reconciliation

- Canonical repository: `stelioswinters/curioid/curioid`; default branch remains `main` at v0.1.621. No changes were pushed to `main`.
- The newest coherent application lineage was `feat/umbra-standalone-lazy-20261209`, exact base `6c5cbffc43b9240117090cd0ae812ef91516d881`. It includes the native Doors98 fix proposed by PR #53, the Food Foundry feature from stacked PR #54, and subsequent standalone UMBRA/Echonoise extraction and integrity work.
- A single combined candidate was created at `fix/echonoise-healthcheck-source-audit-20261210`, currently head `57956ccf73009566eb4ce011ae71e01f13e625f8`, in draft PR [#55](https://github.com/stelioswinters/curioid/pull/55). PR #55 supersedes the review stacks in #53 and #54; those older PRs remain open/unmerged and must not be merged on top of #55.
- Inspected all repository branch heads against the candidate. The remaining branches with unique commits are old, heavily divergent lines: native Dreamforger/QEMU work, community chat/visitor inbox experiments, earlier DUO revisions, previous release fixes and historic audit branches. They are not safe wholesale merges into the v0.1.621 website tree. Their work remains preserved on its branches. The December 7 `diagnose/word-game-mount-failure` change that declares the Echonoise generated-note state is already present in the newer standalone `projects-os-echonoise.js`; no back-merge is needed.
- Repository maintenance files (source backup workflow, manual-only age-limited cleanup workflow, security audit and source-maintenance guidance) are present in the combined tree. The maintenance guide and this handover are updated in this continuation.

### Defects recovered and repaired

1. The lazy Echonoise extraction left two Health Check audits searching `projects-category-operating-systems.js` for symbols that now correctly live in `projects-os-echonoise.js`. Updated the Phoneme Singer and Sound Studio fullscreen/taskbar contracts to inspect the module already fetched by the Health Check, and added explicit regression assertions in `.github/scripts/test-curioid-home-layout.cjs`.
2. The real-browser acceptance then found that DUO's shared board-token theme reintroduced a 2px border on a Tic-Tac-Toe cell after a move. Its player-state selectors were more specific than the old static-grid override. Added explicit `.board-cell.p1` and `.board-cell.p2` selectors to the final Tic-Tac-Toe override so all player states stay borderless and the stationary board background remains responsible for grid lines.
3. Recomputed and synchronized the dependent Health Check SHA-256/SRI pins, homepage runtime URL/SRI pins, and root service-worker hashes, including the updated `duo.html` SHA-256. Do not edit any of these published assets without re-running the release digest and verifier tools.

### Exact-head verification and source package

Both workflows completed successfully on the same candidate SHA `57956ccf73009566eb4ce011ae71e01f13e625f8`:

- Push workflow [#48474269529](https://github.com/stelioswinters/curioid/actions/runs/48474269529): success.
- Pull-request workflow [#48474274431](https://github.com/stelioswinters/curioid/actions/runs/48474274431): success.
- CI helper syntax checks: passed.
- Five Node regression suites: 80/80 tests passed.
- Static release verifier: 669/669 checks passed; 99 public files, 9 HTML documents, 74 JavaScript files, 65 SRI entries, 5 CSP hashes and the worker/cache hash contracts all reconciled.
- Playwright/Chromium catalogue and offline acceptance: passed.
- GitHub Actions packaged and uploaded the source ZIP. It contains 119 tracked GitHub source files, including hidden `.github/` maintenance files, docs, workflows and tests. Inner ZIP SHA-256: `7baec2930ca9b847fbad43101b67cd8b188b322bb54feb08452fe775b116973b`.

### Remaining gates and safety boundaries

- The Cloudflare Pages **branch preview** deployed successfully for candidate commit `57956cc`. The automated workflow's live production Pages probe was skipped for a PR branch. The custom production domain's actual HTML, service worker, asset bytes, response headers and cache behavior remain unverified due to the Cloudflare challenge. Do not describe production delivery as verified.
- Physical phone/tablet testing, broader human keyboard/screen-reader review, and real two-device multiplayer including relay, reconnect and adverse-network conditions remain manual acceptance tasks. Automated Chromium coverage does not replace these.
- PR #55 remains a draft. No merge to `main`, production deployment, cache purge, branch deletion or browser-local user-data operation was performed. Preserve all local browser data.
- The GitHub Actions artifact is temporary; the downloaded source ZIP and its checksum are the current durable handoff. Keep an independent local copy before any merge or release action.

### Safe next continuation

1. Use PR #55 and its exact verified source archive as the only current combined website candidate. Do not combine the old #53/#54 branch stacks again.
2. Complete owner-authorized custom-domain/header/cache verification when the Cloudflare challenge can be resolved without weakening site security.
3. Perform physical mobile, accessibility and two-device multiplayer/relay acceptance before any production promotion.
4. Only after those external checks and explicit owner approval, consider marking PR #55 ready, merging to `main`, and letting the normal production pipeline deploy.


---

## Latest continuation — 2026-12-10 (Echonoise OS-shell retirement and acceptance)

This entry supersedes the older December 10 candidate snapshots above. Exact current application candidate head: `9345d3688ac47709752100bfcc00c3b1aa682821`. The following evidence is tied to this exact commit.

### Recovery and implementation completed

- Recovered the current repository, PR #55, older PRs #53/#54, feature branches, Actions state and this master roadmap. `main` remains `d20f7305972ff26100b237c70293bf4bafee7a42` (v0.1.621); it has not been changed.
- PR #55 is the one combined draft review target. It already contains the verified Doors98 work proposed by #53, Food Foundry Expedition from #54, and the later standalone UMBRA/Echonoise modules. Do not separately merge #53 or #54 on top of it.
- Replaced Echonoise's duplicate OS shell presentation with a focused studio interface:
  - Top-bar Studio Navigator, Studio Settings and fullscreen controls.
  - Removed desktop shortcut icons and desktop welcome panel.
  - Replaced the Start menu with an accessible Studio Navigator retaining all 12 tools/modes.
  - Replaced the generic taskbar with an open-window/audio dock.
  - Kept the sequencer, Piano Roll, arrangement, Vocal Synth, Lexicon Lab, Voicebank Manager, Choir Matrix, Echo Chamber, mixer, Songbook, Settings and Music Arcade.
  - Preserved the `echonoise-os` route, six existing storage identities, Kernel/Exchange adapter, optional lexicon loading and sound cleanup/disposal.
- Repaired the real dock interaction and main-window layout after source review: generated dataset keys now match the event handlers, and dock buttons can minimize/restore windows.
- Found and overrode legacy shared responsive rules that hid the topbar/Studio Navigator. The final CSS rule is narrowly scoped to Echonoise; a regression test ensures it remains visible.
- Added real Chromium assertions for the Navigator toggle and for opening, minimizing and restoring Vocal Synth using the new dock.
- Updated the source-derived OS inventory and canonical handover to describe the actual focused Studio behavior rather than the old desktop/taskbar.

### Exact-head verification: passed

Candidate: `9345d3688ac47709752100bfcc00c3b1aa682821`

- Push workflow [#48484080314](https://github.com/stelioswinters/curioid/actions/runs/48484080314): success.
- Pull-request workflow [#48484086163](https://github.com/stelioswinters/curioid/actions/runs/48484086163): success.
- Five Node regression suites: 80/80 tests passed.
- Static release verifier: 669/669 checks passed.
- Playwright/Chromium catalogue and offline acceptance: passed, including Echonoise Studio Navigator and dock interactions.
- Health diagnostics: 172 passed, 0 failures, 12 warnings. Warnings cover host-owned response-header policy, local asset metadata, static HTML security-sink inventory, declined persistent-storage capability, unavailable WebGPU adapter, local CLS/long-task/animation-frame/interaction samples, and no registered backup artifact. They are warnings, not hidden failures; see the Actions log for exact details.
- GitHub Actions source archive: 125 files; inner ZIP SHA-256 `4204be8f8628974262455f17409a53702f16fd36cdf84dd1b05e13eccdac0bec`. Outer artifact digest: `efb69ffe6f5d0ddceafa21545a93e938391b962965769f15ec0eb4b0cce20a46`.

### Remaining roadmap work

1. AURA: rehome the 11 named components individually. Inspect and migrate ChromaForge, SyntaxMuse, Polyhedron Studio, AetherDAW, PersonaVault, CritiqueDaemon, Control Center, CURIOID Inbox, Creator Workbench, Release Office and Ministry of Mandatory Recreation to their roadmap destinations. Preserve any nonredundant functionality and save/Kernel/Exchange data; do not copy the OS shell.
2. Finish the broader product-structure goals for Sandbox OS and HYPNOGRAFT and verify all old route aliases and catalogue bundle decisions.
3. Food Foundry still needs human play/balance testing even though the deterministic six-service browser path and persistence contracts pass.
4. Complete physical mobile/tablet tests, broader keyboard/screen-reader/zoom and touch acceptance, and real two-device DUO multiplayer testing including relay, reconnect and adverse networks.
5. Performance: investigate the local Health Check warnings (CLS 0.1061, 22 long tasks, 44 long animation frames, interaction sample p75 416 ms). These are local synthetic/browser diagnostics, not field Core Web Vitals or field INP; measure on representative low-end and modern devices before claiming an improvement.
6. Production delivery: custom-domain HTML, worker/assets, response headers and cache behavior remain unverified because Cloudflare challenged the automated production probe. The successful Cloudflare Pages branch preview is not production verification. Owner-side configuration/check is still required.
7. PR #55 remains a draft, unmerged, and undeployed. Do not mark the roadmap complete, retarget/merge, change DNS/Cloudflare or purge production caches without the appropriate owner decision.

### Immediate next batch

Start with AURA destination discovery. Compare each actual `windowContent(id)` / action and storage contract against its intended destination. Pick the most self-contained, nonduplicative component (initially ChromaForge vs the existing Color Lab palette modes), then extract and integrate only after proving the destination behavior, compatibility and integrity-chain changes. Record each migrated app in the inventory and test list.


---

## Latest checkpoint — 2026-12-10 (CI runner compatibility)

This short checkpoint supersedes the earlier candidate commit references. Current branch head: `10470070c7ba992202dbfe26d364643280ae4114`.

- Push Actions [#48484966523](https://github.com/stelioswinters/curioid/actions/runs/48484966523) and PR Actions [#48484972474](https://github.com/stelioswinters/curioid/actions/runs/48484972474) both completed successfully on this exact commit.
- Both runs pass CI helper syntax, the five Node regression suites (80/80), static release verifier (669/669), and full Playwright/Chromium catalogue and offline acceptance.
- A runner portability defect was recovered: `ubuntu-latest` resolved to Ubuntu 26.04, and Playwright's `install --with-deps` failed because several requested font packages were not available. The release workflow now pins `ubuntu-24.04`, and `.github/scripts/test-github-workflow-safety.cjs` asserts that supported runner pin so it cannot silently drift.
- The latest successful source artifact is from push run #48484966523. The inner website ZIP contains 119 repository files and has SHA-256 `bd9a631399f644bb1601841725548ea4e32ed3138c2a05952501629d32607046`. The outer Actions artifact SHA-256 is `b0f5e40cf16afa7e519dc750963fec5f9964d50ff8f53d100cba2fd58ee92a3e`.
- PR #55 remains draft, open and unmerged. `main` remains v0.1.621 at `d20f7305972ff26100b237c70293bf4bafee7a42`. No production deployment or Cloudflare change occurred.

The remaining roadmap is active: migrate AURA's components individually (next inspect ChromaForge against Color Lab's existing Color Alchemist/Palette Extractor/Gradient Atlas modes), finish other product-structure requirements, Food Foundry human balance testing, physical accessibility/mobile and two-device multiplayer tests, performance follow-up, and owner-side production custom-domain/headers/cache verification. Do not mark the roadmap complete until these items have evidence.


---

## Recovery checkpoint — 2026-12-10 (exact combined candidate re-verified)

**Repository:** `stelioswinters/curioid`  
**Canonical production branch:** `main`  
**Production HEAD:** `d20f7305972ff26100b237c70293bf4bafee7a42` (`v0.1.621`)  
**Working candidate:** `fix/echonoise-healthcheck-source-audit-20261210`  
**Candidate HEAD inspected:** `6a207afcc03c81b53b6aa31db60e909a1c0ae0f9`  
**Review target:** [PR #55](https://github.com/stelioswinters/curioid/pull/55), draft, open and mergeable.  
**Date:** 2026-12-10 (Europe/Athens).

### Recovery result

- Re-read the complete Library master handbook (v2.0) and reconciled its roadmap with the repository's current main, feature branches, open PRs, latest commits, Actions runs, source inventory and canonical handover.
- PR #55 is the single current combined candidate. It contains the recoverable Doors98 native overlay/hit-testing work from #53, the additive Food Foundry Expedition work from #54, standalone lazy UMBRA, standalone Echonoise, and their related release-integrity and browser-test fixes. Do not separately merge #53 or #54 on top of #55.
- Main remains unchanged at `d20f7305972ff26100b237c70293bf4bafee7a42`. The current branch is not production and has not been merged or deployed.
- The latest push and PR workflows on exact candidate HEAD `6a207afcc03c81b53b6aa31db60e909a1c0ae0f9` both passed: [push run #48485509597](https://github.com/stelioswinters/curioid/actions/runs/48485509597) and [PR run #48485514378](https://github.com/stelioswinters/curioid/actions/runs/48485514378).
- Exact-head verification: CI helper syntax checks passed; five Node suites passed **80/80**; static release verifier passed **669/669**; Playwright/Chromium catalogue and offline acceptance passed; Health Check reported **172 passed, 0 failures, 12 warnings**. The warnings are documented diagnostics, not test failures or field-device measurements.
- The exact-head Actions source artifacts were present and unexpired at inspection: full GitHub source snapshot artifact ID `16372226372`, digest `sha256:f275998db605d8ae92db868a8c35612d0fa44c695c3e67ea5d331f15438430ad`; website source archive artifact ID `16372012814`, digest `sha256:bb8f596813b5c247e26c99782e55d24482fa533a4eadfa930e00730b59b612c7`. Actions artifact retention is temporary; these IDs are not a permanent source of truth.
- The latest workflow's live Pages/custom-domain probe was skipped because of the Cloudflare challenge. Branch preview success is not proof of production-domain HTML, worker, asset, cache or response-header parity.

### Next implementation batch: AURA / ChromaForge

- The next roadmap task is AURA feature-by-feature rehoming, beginning with ChromaForge.
- Source comparison found that ChromaForge provides a deliberately fixed three-neutral palette, CSS token copy, and a saved palette archive under the existing `aura-synthesis-palettes-v1` key. Color Alchemist already provides editable five-color palette composition, locking, local persistence, export and handoffs to Gradient Atlas and Poster Press.
- Integrate ChromaForge's useful palette-archive/governance workflow into the Color Lab destination without changing or deleting the existing AURA storage key. Preserve the AURA palette archive and its Kernel/Exchange export compatibility until an explicit, tested migration and rollback path exists.
- Do not retire the whole AURA shell or remove its adapter while its other ten components still lack verified destinations. Keep this batch narrow and data-preserving.
- Before changing release-sensitive assets, inspect the existing Color Alchemist, Palette Extractor and Gradient Atlas binders, app/module launch contracts, storage-lock conventions and all SRI/service-worker references. Add source contracts plus real Chromium tests for archive visibility, saving, deletion and reload. Run the existing full release gates on the resulting exact candidate head.

### Remaining external and product acceptance

- Other AURA features still need deliberate destination mapping: SyntaxMuse, Polyhedron Studio, AetherDAW, PersonaVault, CritiqueDaemon, Control Center, CURIOID Inbox, Creator Workbench, Release Office and Ministry of Mandatory Recreation.
- Food Foundry's deterministic seeded Expedition and persistence tests pass, but human balance/playtesting remains.
- Physical phone/tablet testing, wider keyboard/touch/screen-reader/zoom acceptance, real two-device DUO relay/reconnect/adverse-network testing, and a real-browser full-system backup/restore exercise remain external/manual.
- Performance warnings need representative low-end and modern-device measurements. Existing CI interaction/layout samples are not field Core Web Vitals.
- Production custom-domain HTML, service-worker/assets, caches and response headers remain unverified while Cloudflare challenges automated access.

**Release state:** PR #55 remains draft/open/unmerged/undeployed. No production merge, deployment, DNS/Cloudflare change, cache purge, branch deletion or visitor-browser data operation was performed during this recovery.


---

## Latest continuation — v0.1.622 exact-head verification and source package (10 December 2026, Europe/Athens)

### Canonical state

- Repository: `stelioswinters/curioid`.
- Production `main`: `d20f7305972ff26100b237c70293bf4bafee7a42`, visible release `v0.1.621`.
- Current combined candidate code commit: `ca44d6b853479c18dc29beaa36b708f323c23e63`.
- Candidate branch: `fix/echonoise-healthcheck-source-audit-20261210`.
- Review target: [PR #55](https://github.com/stelioswinters/curioid/pull/55), draft, open and mergeable. It remains unmerged and undeployed.
- Do not merge PR #53 or #54 separately on top of #55; their relevant Doors98 and Food Foundry changes are included in the combined candidate.

### Recovery, branch reconciliation and implementation

- Recovered and verified the current master roadmap v2.0, repository branches, PRs, Actions runs, canonical handover and source inventories.
- PR #55 is the current combined browser-website candidate. It carries the Doors98 native body-level overlay/hit-testing repair, the Food Foundry Discovery Lab plus deterministic six-service Expedition, independent lazy UMBRA/Aether/Echonoise modules, the focused Echonoise Studio Navigator/window dock and release-integrity/browser fixes.
- Preserved stable project IDs, old data namespaces and legacy migration paths, Kitchen Pantry v2, Expedition reward idempotency, Kernel/Exchange adapters, Aether/UMBRA/Echonoise data ownership, optional pronunciation lexicon and disposal behavior.
- The first `v0.1.622` run on predecessor commit `a3e4afd95ccf1df81f9f2c327bb2f5d575efe901` exposed one stale Playwright assertion that still expected the old `v0.1.621` homepage update title. The homepage content was correct; the browser test expected the obsolete text. Updated the assertion and its release-history guard, and retained the real browser checks. The corrected candidate is `ca44d6b853479c18dc29beaa36b708f323c23e63`.
- Updated the candidate version to `v0.1.622` consistently across all nine active HTML documents, Curioids build metadata, homepage update notice/footer, root service worker, nested HYPNOGRAFT index digest, root/nested SHA-256 manifests, tests, release workflow artifact names, README, release audit, data inventory, operating-system inventory, maintenance runbook and Cloudflare delivery note.
- Preserved the original README's local preview, test commands, source safety and release-integrity guidance while updating its current release state.
- Audited old branch and PR heads. Older PR #53/#54 are subsumed by #55. DREAMFORGER native-OS and legacy community-chat/other divergent branches are independent or incompatible lineages and were not blindly merged into the browser website. Daily Spark is already part of this candidate. The earlier word-game mount fix is already represented in the standalone Echonoise module.

### Exact-head verification — passed

Both workflows completed successfully on exact candidate commit `ca44d6b853479c18dc29beaa36b708f323c23e63`:

- Push workflow [#48524222184](https://github.com/stelioswinters/curioid/actions/runs/48524222184): **success**.
- Pull-request workflow [#48524231661](https://github.com/stelioswinters/curioid/actions/runs/48524231661): **success**.
- CI helper syntax checks: passed.
- Five Node regression suites: **81/81 passed** (22 District Dash, 12 peer identity, 10 transport/backpressure, 27 homepage/layout, 10 workflow safety).
- Static release verifier: **669/669 checks passed**; 99 public files, 9 HTML documents, 74 JavaScript files, 65 SRI pins, 5 CSP hashes and 66 root plus 29 nested HYPNOGRAFT worker hashes.
- Playwright/Chromium catalogue and offline acceptance: **passed**. 61 project routes checked, all 15 direct-link workspace aliases covered, offline reload passed across 7 categories, zero first-party HTTP failures.
- Health Check: **172 passed, 0 failures, 12 warnings**. Warnings are explicit local capability/diagnostic limitations; they are not hidden failures or field-device measurements.
- The successful PR Actions run produced full GitHub-source archive artifact [16393382703](https://github.com/stelioswinters/curioid/actions/runs/48524231661/artifacts/16393382703) and website-source artifact [16393553005](https://github.com/stelioswinters/curioid/actions/runs/48524231661/artifacts/16393553005).
- Full GitHub-source archive: 125 entries (including 22 `.github/` files), 14,712,384 uncompressed bytes. Inner ZIP SHA-256: `8d773147e7b5954e1e7145e834545f8cd390e471f53fe09fb8c18df6f9d1b440`. Outer Actions artifact SHA-256: `e387c480694270400720bcfe605f8e1d5bdc95d94d9eefd58748474d159b7751`. The archive passed outer and inner ZIP integrity tests plus the embedded checksum.
- The Actions production-domain probe was **skipped** because the Cloudflare challenge remains. This is not a Pages production-domain verification result.

### Remaining master-roadmap work

- Rehome AURA destination by destination, starting with ChromaForge, and preserve `aura-synthesis-palettes-v1` plus Kernel/Exchange compatibility until a verified migration/rollback exists. Do not remove the AURA shell or adapter while its other ten components lack confirmed destinations.
- Finish remaining Sandbox/HYPNOGRAFT/product-structure decisions and compatibility checks.
- Human Food Foundry, Spark Palace and DUO balance/playtesting.
- Physical phone/tablet, broad keyboard/touch/screen-reader/zoom acceptance, real two-device DUO relay/reconnect/adverse-network testing, and real-browser full-system backup/restore.
- Investigate performance on representative low-end and modern devices; local Health Check timing is not field Core Web Vitals.
- Owner-side production verification of custom-domain HTML, root/nested workers, asset bytes, cache behavior and response headers remains open because Cloudflare challenges automated probes.

### Release state

- Candidate: `v0.1.622`, exact code commit above, PR #55 draft/open/mergeable.
- Production: `main` remains `v0.1.621`; no merge, Pages production deployment, DNS/Cloudflare modification or cache purge occurred.
- The website-source ZIP is a source snapshot, not a Git repository; the full GitHub-source ZIP includes `.github/` maintenance files, docs, scripts, tests and workflows, but neither includes `.git/`, browser profiles or visitor data.
- The master roadmap is **not complete**. Continue with AURA/ChromaForge as the next product batch after owner-side release decision; do not declare the master plan finished while the external and product gates above remain open.
