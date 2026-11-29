# CURIOID engineering roadmap

Updated: 2026-11-29. Published source baseline: **v1.421** on GitHub `main`. The current performance pass is preparing a v1.422 candidate; it is not published until its PR is merged and Pages deployment succeeds.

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

The v1.421 main-branch run passed the full Chromium smoke suite and release-integrity checks. GitHub Pages reported a successful deployment. The GitHub-hosted probe against the custom domain received a Cloudflare 403 challenge, so this is not being treated as an independent custom-domain verification. The Cloudflare deploy job skipped because its required repository secrets were empty.

## Current v1.422 performance pass

- Defer the optional Daily Spark and Visitor Toolbox CSS/JavaScript until the browser reaches an idle window, with a bounded fallback delay.
- Keep dynamic assets protected by Subresource Integrity and eligible for verified service-worker caching.
- Add a browser test proving these optional resources are absent during initial startup, then load successfully after the idle callback.
- Preserve the main runtime, catalogue and operating-system launch paths. No project implementation is split or rewritten in this pass.

## Roadmap priorities

### 1. Startup and navigation performance

1. Measure cold and warm visits separately. Record navigation response, DOMContentLoaded, LCP, INP and CLS; do not treat one Health Check screenshot as field Core Web Vitals.
2. Keep nonessential controls, optional tools and background work out of the first render. Use visibility/idle triggers only where a reliable no-idle fallback exists.
3. Audit request priority, preload/preconnect use, cache hit rates and offline update behavior. Avoid preloading megabyte-scale project bundles.
4. Profile long tasks and long animation frames. Move only bounded, deterministic work to Workers or WASM with cancellation, output caps, progress and disposal.
5. Benchmark on a real low-to-mid-range Android device and an ordinary desktop before claiming a measurable improvement.

### 2. Operating-system bundle modularization

The operating-systems category remains a large monolithic bundle (about 2.39 MB), while the shared project core is about 1.81 MB. Split only along real module boundaries with explicit shared APIs. Preserve all project IDs, catalogue registration order, storage ownership, Kernel/Connect/Exchange contracts, application state, SRI, offline precache and cross-OS launch behavior. Do not text-split closures that depend on private helpers.

Proposed sequence:
- map each OS entry point and its transitive helper dependencies;
- extract a small shared OS runtime contract;
- create separately loadable OS modules;
- add per-OS registration, duplicate-ID, SRI and launch/close regression tests;
- compare cold first-open cost for each OS before and after;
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
- Add `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` and `INBOX_ADMIN_TOKEN` as repository Actions secrets. Never commit or paste their values into source, chat or reports.
- Deploy the visitor-inbox Durable Object Worker and edge response-header Worker; verify the health endpoint, real CORS behavior and actual response headers from a normal browser.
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
