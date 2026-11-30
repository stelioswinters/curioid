# CURIOID engineering roadmap

Updated: 2026-11-30. Published source baseline: **v1.425** on GitHub `main` (release-integrity commit `8016fadb7cba0eb02be6f2f93d663c90507b8cfb`). PR #17 (whole-catalogue/Instruction Kernel), PR #19 (email-first Message Desk/deployment simplification), PR #20 (DREAMFORGER Discover/Flathub foundation) and PR #21 (native Qt Quick startup smoke test) are merged. The v1.425 GitHub Pages build/deploy and post-merge website quality workflow succeeded; PR #21's full quality workflow also passed the native and browser jobs. The public homepage fetch still returned cached v1.424 release content, so custom-domain cache freshness remains an explicit verification item.

## Product direction

CURIOID should feel like a small, independent creative playground, not an empty social network. Visitors should find useful things to do immediately, whether anyone else is online or not. Each operating system should retain its own identity while sharing reliable platform services, storage contracts and lifecycle management.

## Published and implemented

- **Visitor Toolbox:** local-first Notepad, Checklist, Text Lab, Palette Lab, Creative Prompt Generator and Bookmark Shelf.
- **Toolbox portability:** versioned full Toolbox backup, schema/size/protocol validation, guarded restore, rollback and scoped local reset.
- **Email-first Message Desk (v1.425):** prepares a message to `info@stelioswinters.com` in the visitor's email app, offers a full-text copy fallback and stores unsent drafts locally. No account, inbox database, recovery-code service or remote API is required. Previously saved online tickets remain local archive copies; new replies are not fetched in CURIOID.
- **Browser Vault:** full-system backup/restore engine with per-resource snapshots, bounded SHA-256 chunks, validated input, verified safety copies, recovery journal, independent read-back and rollback. This is not an atomic snapshot of all browser data.
- **Application lifecycle:** tracked scopes, disposal, frame messaging guards, cleanup of timers/workers/media and stale-load handling.
- **Demand-loaded project catalogue:** project categories are loaded only when selected or opened. The site does not eagerly execute all project modules on the landing page.
- **Release integrity:** homepage footer owns the version; standalone documents, service worker, asset hashes, runtime SRI and Health Check release pins are synchronized by an idempotent script.
- **CI:** one consolidated quality workflow runs release, CSP, storage, lifecycle, feature, performance and Chromium browser checks and packages the source. GitHub Pages publishes the static site. The v1.425 release removes Worker deployment jobs and server-secret dependencies; an optional manual live-domain probe remains separate.
- **v1.422 startup improvement:** Daily Spark and Visitor Toolbox CSS/JavaScript are no longer parser-discovered startup resources. A DOM-ready/idle loader with a 1.6-second idle timeout and 450 ms fallback injects them with SHA-384 SRI. The project runtime remains the only static external script in the initial document; the project catalogue and OS bundles remain demand-loaded.
- **Mobile and keyboard QA:** the permanent Chromium suite checks Toolbox geometry at five phone/tablet widths, Escape/focus return, arrow-key tab navigation, single-column Notes and reduced-motion behavior.

The v1.425 release-integrity refresh advanced v1.424 to v1.425, regenerated seven release/SRI files and passed the deterministic second-run check. The post-merge browser/platform workflow and GitHub Pages build/deploy both completed successfully. Cloudflare Worker deploy jobs are gone from the workflow. A public crawler fetch still returned the older v1.424 homepage while the deployed source and Pages workflow were at v1.425; treat custom-domain cache freshness as unverified until a normal browser or cache-bypassed request shows the new footer.

## Published v1.422 startup improvement

- Daily Spark and Visitor Toolbox CSS/JavaScript are injected after DOMContentLoaded during a browser idle window. The idle callback times out after 1.6 seconds; browsers without requestIdleCallback use a 450 ms fallback.
- Dynamic assets retain SHA-384 SRI, same-origin paths and service-worker cache eligibility.
- Chromium proves these optional resources are absent before idle, then loads them and verifies all SRI attributes.
- Performance contracts enforce a 200 KiB initial HTML shell budget and 340 KiB essential runtime budget. These are source-size/request-shape checks, not a Core Web Vitals result.
- The main runtime, catalogue, category assets and OS launch code were not changed by this pass.

## v1.422 mobile and keyboard coverage (merged PR #13)

- Chromium checks the Toolbox at 320, 360, 375, 520 and 768 CSS pixel widths.
- It verifies the panel remains within the viewport, the internal panel has no horizontal spill, the Notes editor stacks at 320px, Escape returns focus to the launcher, arrow keys move the selected tab, and reduced-motion disables its transitions.
- PR #13 was merged; its main-branch browser workflow and Pages deployment succeeded. These are regression checks, not a substitute for manual iOS/Android and assistive-technology testing.

## v1.423 Food Foundry binder extraction (published on main)

- The 178,820-byte Food Foundry / NOURISH binder and pantry catalogue now live in `projects-os-food-foundry.js`, outside the 2,218,883-byte operating-systems category bundle. Approximately 175 KB of source moved out of the category bundle; it is requested only when NOURISH opens.
- All seven OS entries remain registered synchronously. A synchronous lifecycle-aware wrapper starts the module request on open and returns cleanup immediately.
- The loader uses a same-origin URL, SHA-384 Subresource Integrity, a 15-second timeout and a retryable error state. A late module result is ignored when the host has been disposed or replaced; a successfully fetched module can remain registered for a later open.
- The module is included in the service-worker SHA-256 manifest, on-demand cacheable assets and explicit OS critical precache.
- The v1.423 main-branch static binder contract, release-integrity refresh, persistence/security/platform audits and normal Chromium open/close/SRI checks passed. Offline delivery is now checked by the dedicated service-worker smoke test described below; this does not imply that every project has full offline coverage.
- PR #16 is merged (main commit 1efd9b6) and its Chromium regression test injects a first-request failure, verifies the retry action, delays the second response, closes the OS before the response is released, confirms the disposed host is not mounted, and reopens from the cached module. The separate `tests/service-worker-offline-smoke.cjs` test is now part of the standard browser workflow. It verifies active-worker release identity, the explicit diagnostic precache, Food Foundry's exact SHA-256, offline retrieval, stale/forged hash rejection and first offline opening of NOURISH. The PR #23 browser run passed the full suite. This remains a focused test of the Food Foundry offline path, not every project or every update/recovery failure.

## Roadmap priorities

### 1. Startup and navigation performance

1. Measure cold and warm visits separately. Record navigation response, DOMContentLoaded, LCP, INP and CLS; do not treat one Health Check screenshot as field Core Web Vitals.
2. Keep nonessential controls, optional tools and background work out of the first render. Use visibility/idle triggers only where a reliable no-idle fallback exists.
3. Audit request priority, preload/preconnect use, cache hit rates and offline update behavior. Avoid preloading megabyte-scale project bundles.
4. Profile long tasks and long animation frames. Move only bounded, deterministic work to Workers or WASM with cancellation, output caps, progress and disposal.
5. Benchmark on a real low-to-mid-range Android device and an ordinary desktop before claiming a measurable improvement.

### 2. Operating-system bundle modularization

After the Food Foundry extraction, the operating-systems category bundle is 2,218,883 bytes (about 2.22 MB); the shared project core is about 1.81 MB. The following binder sizes describe the pre-extraction v1.422 source inventory, showing where the remaining weight is concentrated:

| Binder | Source bytes |
|---|---:|
| Doors98 (`bindDead`) | 1,209,715 |
| AURA Synthesis | 275,359 |
| Echonoise | 272,770 |
| Food Foundry / Nourish | 173,533 |
| UMBRA OS | 150,468 |
| Aether | 93,674 |
| DREAMFORGER host | 1,212 |

Doors98 was about half of the pre-extraction bundle. Its binder directly references 28 top-level helpers/constants. A conservative dependency scan estimates a 1.25 MB closure including the binder; this scan intentionally over-approximates some references and is a planning map, not an extraction-ready dependency graph. Six OS binders share the fullscreen helper, and four share the lazy pronunciation-data loader.

The core currently requires each category to register its complete expected project-ID set at once, and calls the binder synchronously during mount. Do not loosen those contracts casually. A safer extraction shape is to keep the current complete category registration and markup functions, replace each heavyweight binder with a synchronous lifecycle-aware wrapper, then load that OS's module on demand using same-origin SHA-384 SRI. The wrapper must:
- return cleanup immediately and ignore the eventual result of an in-flight load after the app closes; a fetched module may remain cached for the next open;
- never bind a module after its host has been disposed or replaced;
- show an accessible retry/error state when the chunk fails integrity or network checks;
- expose only a small, explicit shared OS helper contract;
- keep per-OS storage, Kernel/Connect/Exchange ownership and desktop lifecycle unchanged;
- retain each module in verified offline caching, with a defined offline fallback.

A per-OS module should not be considered complete until Chromium has opened and closed every OS, retried after a network or integrity failure, verified service-worker offline behavior, and confirmed the complete published project registry is still present.

Proposed sequence:
- finish a symbol-resolved dependency graph for each binder (distinguish true lexical dependencies from similarly named local variables);
- identify the shared fullscreen and pronunciation-data contracts, and expose them deliberately rather than copying core state;
- finish Food Foundry's failure/retry/close-during-load Chromium test and a real service-worker offline test;
- use the Food Foundry extraction as the reference pattern only after those checks pass, then select the next low-risk binder;
- only then move the remaining binders into their own chunks and update the worker's verified asset manifest;
- compare cold first-open cost for each OS before and after on a slow connection and an ordinary desktop;
- retain a rollback path until every OS passes.

### 3. Shared stylesheet and rendering

The project stylesheet is about 1.02 MB with roughly 8,700 CSS rules. Before rewriting it:
- inventory selectors by project and shared component;
- identify duplicate declarations, dead selectors and rules duplicated across OS themes;
- measure style recalculation and layout cost while opening/closing each OS;
- move toward shared primitives plus per-category/per-OS style chunks where boundaries are proven;
- preserve responsive layouts, visual identities, reduced motion, focus states and print/export behavior.

Minification alone is not the final goal; reduce bytes and browser work without flattening the visual systems.

### 4. Controls, accessibility and interaction reliability

- Review Health Check selector candidates against actual event delegation, native browser actions and dynamic controls. Candidate counts are not bug counts.
- Add focused interaction tests for every high-value workflow: open/close, save/reload, import/export, permission denial, offline recovery, keyboard navigation, dialogs and destructive confirmation.
- Check accessible names, form labels, focus return, focus visibility, target sizes, contrast, zoom and reduced-motion behavior.
- Add a keyboard-only and screen-reader review pass. Automated landmark/name checks are not a complete WCAG audit.
- Keep diagnostics read-only by default and never force-click downloads, uploads, resets or navigation.

### 5. Security, privacy and deployment

- Complete the DOM sink review by tracing untrusted data into each HTML/URL/attribute/style sink; do not bulk-replace safe template-controlled markup.
- Keep the Message Desk email-first: mailto handoff, copy fallback, clear unsent status and local draft storage. No background send or false delivery confirmation.
- GitHub Pages does not apply the repository `_headers` file. v1.425 removed that ineffective file and the unused response-header Worker deployment. Document-level CSP remains; do not claim server response headers such as `frame-ancestors` are enforced unless the host actually returns them. Cloudflare DNS/proxy settings are separate and have not been changed.
- Use the manual live probe to check the published footer, SRI, service worker, manifest and CSP meta. A Cloudflare 403 edge challenge means live status is unknown, not passed.
- Keep analytics, cloud sync and accounts opt-in; local-only features must remain useful without them.

### 6. Storage, offline and release safety

- Drill full-system backup/restore on disposable browser profiles, including interrupted restores, quota exhaustion, corrupt chunks, missing stores and rollback verification.
- Verify multi-tab backup coordination and service-worker update behavior through real tab close/restart scenarios.
- Test iOS, Android, Brave, Chrome and Firefox for downloads, clipboard, offline mode, zoom and viewport changes.
- Retain one authoritative version and keep generated SRI/cache manifests deterministic and idempotent.

### 7. DREAMFORGER evolution

- Continue the browser-hosted OS as an integrated part of CURIOID using the existing Kernel, Connect, App SDK and Exchange.
- Native baseline: Fedora 44 bootc image, KDE Discover + signed Flathub system remote, fixed-ID Qt Quick shell and CI tests for the native resolver plus real QML startup. PR #20 and PR #21 are merged; see `dreamforger-native-os/ROADMAP.md`.
- Next native gate: produce a disposable UEFI VM image, boot it, verify SDDM/Plasma and shell recovery, then test a real Flatpak install, launch, update and removal. The current CI container build is not a VM boot or install test.
- Keep native OS work behind an independent validation gate: physical USB boot, signed update and rollback, Secure Boot, encrypted storage, suspend/resume, hardware drivers and recovery.
- Validate each Windows/Linux/macOS application through a named compatibility runtime. Do not promise universal binary compatibility based on extensions or packaging alone.
- Keep native capabilities scope-limited, schema-validated and fail-closed. Browser iframe isolation is not a hardware security boundary.

## Release acceptance criteria

A change is complete only when:
- the relevant source and browser tests pass on the PR and merged `main`;
- the release-integrity script is idempotent and all SRI/cache hashes agree;
- the Pages deployment succeeds;
- the live result is verified from a normal browser when the domain's edge protections block automated probes;
- any service needing external credentials is actually deployed and exercised, not merely marked as a successful skipped workflow;
- limitations and owner/device-dependent tests are clearly recorded.


## Whole-site and Instruction Kernel audit — 2026-11-29

The whole-site and Instruction Kernel audit was merged in PR #17 and is part of v1.424. The 60-project mount/close pass, 2,368-control inventory, six-viewport scan, VANTA DECK session reset, Curioids guide handling, Food Foundry offline precache and Instruction Kernel v1.6.0 contracts are now in main. The inventory is not a claim that every control has been activated.

The full findings and test limits are recorded in docs/END-TO-END-AUDIT-2026-11-29.md. The local policy contract is documented in docs/AI-INSTRUCTION-KERNEL-v1.6.0.md.


## v1.425 merged — email-first support and deployment simplification

- Replaced the server-backed Message Desk with a prefilled `mailto:` draft to the public contact address, plus a copy-to-clipboard fallback.
- Added local draft save/load/delete. No remote endpoint is called and the interface never says an email was sent.
- Preserved already downloaded online tickets as local archive copies; new replies cannot be fetched from the retired online inbox.
- Removed the visitor-inbox Worker, admin console, Worker tests and Worker deployment jobs. Removed the unused `_headers` file because GitHub Pages does not apply it.
- Kept Cloudflare DNS/proxy settings separate from this code change. If a historical Worker is still deployed, inspect it and export any needed ticket data before manually removing it; deleting repository source does not undeploy a remote Worker or delete its stored data.
- Kept response-header limitations explicit: document CSP remains, but GitHub Pages does not provide repository-controlled custom response headers. No inbox or edge-header Worker deployment is part of the current code path.

The v1.425 implementation is merged and GitHub Pages reported a successful deployment. PR #19's full Chromium/platform workflow and the post-merge quality workflow passed. The remaining live-host task is to verify the custom domain from a normal browser and resolve the stale v1.424 public fetch; a cache purge should be targeted only after the actual response/cache path is identified. A blocked automated live probe remains unknown, not passed.

## PR #21 merged — native Qt Quick startup smoke test (2026-11-30)

- Added a `--smoke-test` mode that loads the compiled DREAMFORGER Qt Quick application and exits before entering the interactive GUI event loop.
- Added an offscreen CTest target, `dreamforger-shell-qml-smoke`, with a 20-second timeout, plus a Python contract that keeps the test registered.
- PR #21's full quality workflow passed: browser smoke, native schema/contracts, C++ resolver CTest, the new QML startup CTest, source packaging and Fedora 44 bootc image build. The QML startup test passed in 0.09 seconds; both CTest targets passed.
- This confirms the shell module can be instantiated in CI. It does not confirm a graphical login, a UEFI VM boot, real Discover browsing, Flatpak installation, hardware support or rollback.


## PR #23 merged — DREAMFORGER UEFI/QEMU evaluation-disk path (2026-11-30)

- Added a separate `vm` Containerfile target for a disposable test image. It uses an owner-supplied Ed25519 public key, disables SSH password authentication and root SSH login, opens SSH only in the VM test firewall configuration and limits passwordless sudo to `passwd dreamforger`.
- The ordinary `final` runtime target remains unchanged and contains none of the VM-only SSH/sudo additions.
- The normal Fedora 44 bootc image and the separate VM target both built successfully in CI. The PR's browser suite, native contracts and source-package job also passed in workflow run `46358665350`.
- A manual workflow option now converts the VM target to a QCOW2 disk using the current osbuild Image Builder CLI, checks it with `qemu-img`, computes SHA-256 and uploads a seven-day artifact.
- The actual Image Builder conversion was skipped in PR CI because it requires the owner’s public key. No QCOW2 artifact has yet been produced or booted. UEFI boot, graphical login, Discover/Flatpak install-update-remove, hardware and rollback tests remain open.
