# CURIOID engineering roadmap

Updated: 2026-11-29. Published source baseline: **v1.423** on GitHub `main` (release commit `7a14fc11bca8bdea05ffc7d883855794613bfdfc`). PR #13's mobile, keyboard and reduced-motion coverage is merged. The Food Foundry / NOURISH lazy-binder extraction is included in v1.423; platform quality and the GitHub Pages deployment completed successfully.

## Product direction

CURIOID should feel like a small, independent creative playground, not an empty social network. Visitors should find useful things to do immediately, whether anyone else is online or not. Each operating system should retain its own identity while sharing reliable platform services, storage contracts and lifecycle management.

## Published and implemented

- **Visitor Toolbox:** local-first Notepad, Checklist, Text Lab, Palette Lab, Creative Prompt Generator and Bookmark Shelf.
- **Toolbox portability:** versioned full Toolbox backup, schema/size/protocol validation, guarded restore, rollback and scoped local reset.
- **Private Message Desk UI and backend source:** asynchronous support, feedback, bug reports and ideas, visitor recovery codes, owner replies and ticket status actions. The Cloudflare Worker is in the repository, but production activation remains blocked until its secrets are configured.
- **Browser Vault:** full-system backup/restore engine with per-resource snapshots, bounded SHA-256 chunks, validated input, verified safety copies, recovery journal, independent read-back and rollback. This is not an atomic snapshot of all browser data.
- **Application lifecycle:** tracked scopes, disposal, frame messaging guards, cleanup of timers/workers/media and stale-load handling.
- **Demand-loaded project catalogue:** project categories are loaded only when selected or opened. The site does not eagerly execute all project modules on the landing page.
- **Release integrity:** homepage footer owns the version; standalone documents, service worker, asset hashes, runtime SRI and Health Check release pins are synchronized by an idempotent script.
- **CI:** one consolidated quality workflow runs release, CSP, storage, lifecycle, feature, performance and Chromium browser checks; packages the source; and conditionally deploys Cloudflare Workers.
- **v1.422 startup improvement:** Daily Spark and Visitor Toolbox CSS/JavaScript are no longer parser-discovered startup resources. A DOM-ready/idle loader with a 1.6-second idle timeout and 450 ms fallback injects them with SHA-384 SRI. The project runtime remains the only static external script in the initial document; the project catalogue and OS bundles remain demand-loaded.
- **Mobile and keyboard QA:** the permanent Chromium suite checks Toolbox geometry at five phone/tablet widths, Escape/focus return, arrow-key tab navigation, single-column Notes and reduced-motion behavior.

The v1.423 main-branch Chromium suite, release-integrity checks and platform audits passed; GitHub Pages reported a successful deployment. The Cloudflare Worker job did not deploy: its guarded step skipped because `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` and `INBOX_ADMIN_TOKEN` were empty. The custom-domain probe also received a Cloudflare 403 challenge, so the latest source/Pages build is verified but the live custom-domain content and Worker services are not independently verified.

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
- The v1.423 main-branch static binder contract, release-integrity refresh, persistence/security/platform audits and normal Chromium open/close/SRI checks passed. These checks do not yet prove the module works while offline.
- PR #16 is merged (main commit 1efd9b6) and its Chromium regression test now injects a first-request failure, verifies the retry action, delays the second response, closes the OS before the response is released, confirms the disposed host is not mounted, and reopens from the cached module. The main-branch browser run passed. A dedicated service-worker offline/failure test remains outstanding.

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
- Add `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` and `INBOX_ADMIN_TOKEN` as repository Actions secrets. The v1.423 run confirmed these are currently missing because the deploy step skipped. Never commit or paste their values into source, chat or reports.
- Deploy the visitor-inbox Durable Object Worker and edge response-header Worker; verify the health endpoint, real CORS behavior and actual response headers from a normal browser. The current GitHub-hosted live probe is challenged with Cloudflare HTTP 403, so a green job is not proof of a live content check.
- Test one genuine visitor ticket, a correct and incorrect recovery code, owner reply, close/reopen, expiry cleanup and the offline unsent-draft path.
- Keep analytics, cloud sync and accounts opt-in; local-only features must remain useful without them.

### 6. Storage, offline and release safety

- Drill full-system backup/restore on disposable browser profiles, including interrupted restores, quota exhaustion, corrupt chunks, missing stores and rollback verification.
- Verify multi-tab backup coordination and service-worker update behavior through real tab close/restart scenarios.
- Test iOS, Android, Brave, Chrome and Firefox for downloads, clipboard, offline mode, zoom and viewport changes.
- Retain one authoritative version and keep generated SRI/cache manifests deterministic and idempotent.

### 7. DREAMFORGER evolution

- Continue the browser-hosted OS as an integrated part of CURIOID using the existing Kernel, Connect, App SDK and Exchange.
- Keep native OS work behind an independent validation gate: reproducible x86_64 image, VM boot, physical USB boot, signed update and rollback, Secure Boot, encrypted storage, suspend/resume and real device drivers.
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

A separate audit branch, audit/end-to-end-kernel-hardening-v1.424, is being prepared. It upgrades the local deterministic Instruction Kernel to v1.6.0; adds an adversarial Node VM policy suite to required CI; expands Chromium project loading to every catalogue entry and records a per-project action inventory without auto-activating destructive, file, permission or device controls; samples six viewport widths per project; corrects the release-refresh git add allowlist; makes live-deployment verification fail rather than report success when Cloudflare returns 403; and splits edge-header and visitor-inbox deployment into independent secret gates. The live smoke will verify required edge headers and inbox health/CORS after deployment. These changes remain pending until the branch's PR and CI are complete; they are not yet part of the v1.423 main release.

The full findings, priorities, expected test outcomes and owner-controlled tasks are recorded in docs/END-TO-END-AUDIT-2026-11-29.md. The revised local policy contract is documented in docs/AI-INSTRUCTION-KERNEL-v1.6.0.md.
