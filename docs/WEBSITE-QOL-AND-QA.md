# CURIOID — Website optimisation and QOL

## Baseline to remeasure

Recovered v1.406/v1.407-era diagnostics identified large shared assets: projects-core about 1.8 MB, projects-styles about 1.0 MB, the operating-systems category about 2.4 MB, and vocal lexicon data about 3.0 MB. A previous browser diagnosis saw a longest task around 1.5 seconds and a cumulative blocking proxy around 6.3 seconds. These are historical signals; remeasure the exact current release before claiming a current regression.

## Performance priorities

1. Measure startup, FCP/LCP/INP/CLS, long tasks, JS parse/eval, CSS recalculation, image decode, network waterfalls and memory.
2. Split category bundles; keep catalogue metadata small and load project code only when opened.
3. Virtualise catalogues while preserving keyboard, anchor and accessibility behavior.
4. Defer inactive project styles and reduce global CSS work only with visual regression tests.
5. Pause hidden animations/audio, cap concurrent decoders/downloads, use workers for expensive parsing, and dispose observers/listeners/timers/AudioContexts/object URLs.
6. Every project implements mount/suspend/resume/dispose. Repeated open/close must return resource counts near baseline.
7. Keep service-worker integrity and release IDs aligned with the homepage footer; test offline and stale-release behavior.

## QOL across the site

- **Search:** the catalogue search and command palette already cover projects and actions. Extend discovery to docs, saved creations and help without uploading local content.
- **Personal shortcuts:** the Control Panel already stores favourites and recent projects locally, restores up to eight experiences from the last session and supports recovery import/export. Next, unify pinned apps and a more reachable start-page surface without creating duplicate storage.
- **Command palette:** already present with keyboard access. Continue adding useful actions and clear shortcut hints as new site functions arrive.
- Undo/redo for reversible edits; clear project history for mutations.
- Consistent loading/saving/progress/offline/error states and safe local autosave.
- Keyboard, screen-reader, focus restoration, scaling, contrast and reduced-motion support.
- Reliable import/export validation, schema migration and conflict resolution. Browser Vault has the full-system source implementation; the Visitor Toolbox now has a versioned local JSON backup. Both still need end-to-end restore/failure drills on disposable browser profiles.
- Touch-sized controls and responsive layout without hiding existing features.

## Exhaustive interaction test model

Every control gets a stable action ID, owner project, action category, safety class, expected output/state, fixture and test ID. Do not infer action semantics only from the button label.

- Read-only actions: activate and assert output.
- Reversible state changes: activate, assert and restore.
- File writes/deletes: disposable filesystem fixtures only.
- Permission/network/device actions: mock first; separately test grants on a dedicated device.
- Destructive reset/payment/account actions: disposable accounts/data or explicit manual sign-off.

Each action test asserts pointer and keyboard behavior, success/error/cancel paths, rapid double activation, reopening and cleanup. Merely clicking a button is not coverage.

CI should inventory every catalogue project, mount every room at least once, execute registered actions against fixtures, capture console/page/network failures, test mobile/desktop widths, run accessibility checks and soak repeated open/close sessions. Performance budgets must be based on measured hardware classes.

## Native transition

The static website stays useful without a native companion. Native mode is optional and paired explicitly. The bridge may open a registered native app or a user-selected file using named capabilities; it never exposes arbitrary host shell execution.


## Deployment parity gate

The post-deployment smoke test is part of the canonical browser-quality workflow. On pushes to `main`, after the local browser suite passes, it retries the published site and verifies:

- Homepage footer release and `curioid-release` metadata match the repository build.
- The service worker reports that same footer-owned release.
- The runtime preload SHA-384 integrity value matches the published runtime bytes.
- The runtime's Health Check SHA-256/SHA-384 pins match the published Health Check module.
- The web app manifest parses and the four standalone tools return HTML with HTTP 200: Applications & Tools, Chroma Loom, Curioids and Music & Audio.
- Cache-busting requests and bounded retries distinguish a Pages/CDN propagation delay from a broken deployment.

The same script has a local `--self-test` mode, so release/worker/hash drift is caught before any deployment. Host response-header observations are warnings rather than false deployment blockers because `_headers` support depends on the hosting/CDN layer.

## Workflow ownership and Pages boundaries

The native DREAMFORGER schema tests and bootc image build are conditional jobs inside the existing CURIOID browser-quality workflow. This avoids creating a separate always-present workflow for every project area; native image builds run only when native OS files change or when explicitly requested from workflow dispatch. The source-only `docs/` and `dreamforger-native-os/` directories are excluded from the static Pages output. The browser-only CURIOID site remains independently usable and does not ship a host bridge or execute native binaries.

## Advanced platform pass — 2026-11-29

- VANTA DECK's CPU benchmark now uses a dedicated Worker first, with a yielding fallback and disposal cancellation. Its WebGPU check executes a tiny deterministic WGSL compute workload and validates GPU readback; API presence alone is not treated as proof of GPU compute.
- Health Check reports separate encoder/decoder availability, AudioWorklet, OPFS, persistence-request exposure, IndexedDB, workers, WebAssembly, cross-origin-isolated SharedArrayBuffer, WebGL2, MediaCapabilities, MediaRecorder, WebRTC, Prioritized Task Scheduling, Navigation API and View Transitions. This is local feature detection only; it does not request permissions or transmit a device profile.
- DREAMFORGER storage keys are centralized. Clear-all, storage health and migration inventory use the same contract; the nested service worker now validates the full transitive import graph for the offline module precache.
- Storage access is guarded when privacy settings make the localStorage getter unavailable or throw. Career Suite differentiates unavailable from empty storage and retains corrupt serialized bytes for recovery.
- Shell-preference writes are epoch-checked at the time they were queued; stale tabs and delayed layout timers cannot restore preferences after Clear all data. The clear flow cancels its own pending timer and warns accurately if an interrupted operation may have removed some records. A `clearing:` tombstone blocks all subsequent writes, including after reload, until the clear operation is successfully completed.
- New contract tests protect storage reset and stale-write behavior, denied storage, Career Suite recovery, offline module dependencies, migration-preview non-mutation, storage accounting, merge conflict handling, lock behavior, shell preference normalization and career-project isolation.

The live site baseline is v1.411. The homepage footer remains the only release authority; metadata, offline shell and embedded DREAMFORGER follow it without a separate studio version. Regenerate runtime SRI, Health Check pins, nested app-loader pins and service-worker hashes with the release-integrity script after any release-asset change, then run it a second time to prove idempotence. Local source checks do not prove a Pages/CDN release.


## Live v1.411 acceptance gates — 2026-11-29

The deployed CURIOID homepage was checked directly and displays v1.411 in its footer and release metadata. The visible release history also includes v1.410 and v1.411. Keep this release as the baseline when integrating earlier clone work.

The following items remain open until the corresponding evidence exists:

- **Security response headers:** GitHub Pages does not consume the repository _headers file. The Cloudflare Response Header Transform instructions in .github/CLOUDFLARE-SECURITY-HEADERS.md are the deployment path. Verify actual HTTPS response headers on the homepage and standalone documents, including error responses, before marking this complete.
- **Echonoise audio quality:** static source checks and browser API availability do not prove perceived sound quality. Perform real playback checks through desktop speakers and headphones, at low and normal listening levels, and verify voice onset, consonant clarity, clipping, channel balance and cleanup after close.
- **Control wiring and names:** the latest report identified 760 controls without obvious static wiring evidence and six possible accessible-name candidates. These are review candidates, not proven defects. Inspect each exact control and test its pointer, keyboard, screen-reader name and resulting state without force-clicking destructive actions.
- **Full-system backup:** Browser Vault had no verified full-system backup in the reported state. Create an export, inspect its contents and metadata, and test restore into a disposable browser profile before claiming backup recovery is complete.

Do not turn a source audit, a detected API, a successful HTML response or a generated archive into a stronger claim than the evidence supports. Preserve these four items as explicit release acceptance gates until they have been independently verified.


## Live health report — v1.411, 2026-11-29

The latest user-run Health Check reported all seven category bundles loaded and executed through the production SRI loader; 59 project IDs registered, registry audit passed, and 60 catalogue rooms registered including Sandbox OS. All four standalone pages returned HTTP 200. The service worker was active and controlling the page, its 16 required shell entries were cached, the 17 critical project assets were verified, and runtime, styles, category and standalone app scripts matched their current SRI/cache identities.

The current viewport measured 0 px document horizontal overflow and no visible label clipping. The report found no broken fragment links, duplicate IDs, unresolved ARIA references, or security/render issues. These results apply to the tested desktop viewport and loaded session only; they do not prove every closed app's behavior or a full WCAG audit.

Performance signals to keep tracking: seven 50 ms+ long tasks with a 502 ms maximum; 27 long animation frames with a 517 ms maximum; 1,465 ms sampled long-task total; 1,140 ms animation-frame blocking total; 160 ms p75 local interaction duration; and a 1.8 MB shared core plus a 2.39 MB OS category bundle. The category and app bundles remain on-demand; do not eagerly load the operating-system category from the homepage. Prioritize smaller per-OS modules only after a dependency map and regression harness exist.

The new Daily Spark is a separate 8 KB-class local module, loaded with SRI and cached by the service worker. It opens an existing project only after an explicit click, rotates by the visitor's local date, stores at most 90 completion records locally and coordinates writes through Web Locks where available. It adds no network call, account, analytics, Worker or eager OS bundle loading.

The update prompt now has one release-scoped ownership claim. Both the stale-release dialog and Control Panel use the same all-shell updater and the same “Update CURIOID” wording; the root worker and an already-registered DREAMFORGER worker are refreshed together. Existing cross-tab service-worker activation safety remains in place: when multiple CURIOID tabs are open, the update action asks the visitor to close the other tabs rather than forcing an unsafe activation. Storage and caches are never cleared by the update action.

Open acceptance gates remain: Cloudflare response security headers have to be configured and verified at the host; Echonoise needs a physical speaker/headphone listening test; 760 controls without obvious static wiring evidence and six possible accessible-name candidates need targeted manual review; and no verified full-system backup/restore test exists yet. The user report found four individual OS backups but not a full-system recovery backup. Do not mark any of those items complete based on a static source check or archive creation.


## Visitor Toolbox data portability — v1.419 candidate

The Visitor Toolbox now has one versioned JSON export/restore path for notes, checklist items, tickets, unsent message drafts and bookmarks. Import validates the complete payload before writing, rejects unknown bookmark protocols and oversized fields, and restores previous localStorage values if one of the writes fails. A separate reset removes only the toolbox keys and its session-scoped message-service identifier. Backups contain ticket recovery codes; the UI warns users to keep the file private. The backup does not include transient Text Lab contents or the session identifier. The browser test exercises export, restoring into cleared storage, preserving ticket replies and clearing the data again.

The Text Lab also has a direct Save to Notepad action, with an explicit empty-input guard and the same note-size limit as the editor. Its browser smoke check verifies the complete handoff.
