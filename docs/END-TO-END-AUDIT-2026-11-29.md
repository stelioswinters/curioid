# CURIOID end-to-end audit and implementation plan

**Review date:** 2026-11-29  
**Repository baseline:** GitHub main v1.423 at the start of this audit  
**Audit branch:** audit/end-to-end-kernel-hardening-v1.424  
**Scope:** public website, catalogue, standalone apps, browser operating systems, DREAMFORGER, local Kernel/Connect services, Visitor Toolbox, visitor Message Desk, release/deployment pipeline and the Instruction Kernel.

## 1. Executive result

CURIOID has a coherent and unusual product direction: an independent creative playground with games, audio, visual tools, small experiments and browser-hosted operating systems. It gives visitors things to use without requiring a social network, account or live community presence. The local-first Toolbox, project catalogue, shared Kernel/Connect contracts, app lifecycle tracking and release-integrity work are meaningful strengths.

The largest gap is not a lack of features. It is **evidence that the version and integrations people receive are the same ones the source and tests describe**, followed by proof that real actions work and recover safely.

At the start of this pass, repository source declared v1.423 while the public custom-domain page was exposing v1.420 in the inspected response. A GitHub-hosted live probe has also received Cloudflare HTTP 403. That means the actual experience after edge caching and service-worker control remains **unverified**, not simply old but working.

The previous automated browser test inventoried the catalogue but mounted a targeted sample. It did not activate all controls, and appropriately avoided blind clicks on destructive or device-facing actions. This pass expands the browser run to open and close every catalogue project, inspect its interactive controls and sample six viewport widths per project. It also retains a machine-readable action inventory. These checks are being added on a branch; they are not yet a claim that all actions have passed.

## 2. Evidence and limits

Three kinds of evidence must remain separate:

- **Source verified:** the repository contains the code, configuration or contract.
- **Automated regression verified:** the named test ran and passed against the checked-out source in CI.
- **Live verified:** a normal browser or unblocked live probe exercised the published domain, edge headers, service worker and real remote service.

A source file is not proof of deployment. A green job that skips deployment is not proof of a service. A successful HTML response is not proof that the JavaScript application or its actions work. A detected browser API is not proof of a usable device capability.

The custom-domain Cloudflare challenge prevents the current GitHub runner from establishing live parity. A normal interactive browser session must confirm the result after deployment. The exact source-to-live release mismatch must not be hidden by calling a Pages build success a live-site pass.

## 3. Product, audience and positioning

### Strengths

- Clear umbrella concept: CURIOID is a collection of distinct, independently useful creative worlds rather than an empty social feed.
- Diverse entry points for different visitor interests: games, audio, visual design, tools, research, odd archives and operating systems.
- Local functionality is available immediately, even when no other visitor is online.
- The Toolbox offers private notes, checklists, text utilities, palettes, prompts and bookmarks.
- Visitor support is asynchronous rather than pretending a live operator or community is always present.
- The seven browser OS entries share platform contracts but retain distinct presentation and purpose.
- The DREAMFORGER direction is documented as a real native Linux distribution target, not a claim that a web page can run every Windows, macOS and Linux binary.

### Risks and opportunities

- The catalogue is broad enough that first-time visitors may not know where to begin. Improve start-here paths and explain the benefit in plain language before exposing internal project architecture.
- Some names are intentionally abstract. Pair them with concise task-oriented labels such as “make music”, “edit images”, “play a quick game” and “organise research”.
- Make the distinction between browser OS simulation, browser-native tool and future native DREAMFORGER explicit where capability could otherwise be misunderstood.
- Avoid marketing language that implies generative AI, universal app compatibility, live community or cloud sync when those services are not configured.

## 4. Architecture and navigation

### Current shape

- One primary homepage with seven browsable collections and a dynamically loaded project catalogue.
- Project modules are separated by category and loaded when needed.
- Four standalone HTML app entry points exist: Applications & Tools, Chroma Loom, Curioids, and Music & Audio.
- Seven browser OS experiences are registered in the operating-system collection.
- Shared services live in the project core: the application Kernel, Connect permissions/messages/events, local data adapters, artifacts and workflow support.
- DREAMFORGER has its own browser application modules and a separate native OS prototype under dreamforger-native-os/.
- Static source/docs/tests are separated from the public Pages output using the site build configuration.

### Strengths

- The homepage does not eagerly render every category.
- Project IDs and categories are checked in the browser regression suite.
- A footer-owned release number is synchronized with document markers, service-worker release, runtime hashes and health-module pins.
- The site has a command palette, catalogue search, Control Panel and visitor Toolbox.
- Each standalone app has its own entry page rather than requiring it to load the full homepage first.

### Issues to address

- Cross-check navigation labels and project cards against actual app names, capabilities and status. Retire stale “chat” language where the current experience is asynchronous Message Desk.
- Provide a consistent route back to the catalogue from standalone tools and embedded operating systems.
- Ensure search covers documentation/help and offers task-oriented results, not just project names.
- Add a stable support/help route from empty states, loading errors and unsupported-device warnings.
- Make the start page useful without requiring visitors to understand Kernel, OS, category or package concepts.

## 5. Page layouts, visual design and branding

### Strengths

- Strong visual identities and preview palettes make projects distinguishable.
- The homepage has a consistent dark visual foundation and semantic motif families.
- Independent OS shells preserve their own visual language.
- Motion can be reduced, and the Toolbox has explicit mobile sizing and focus-return coverage.

### Audit requirements

- Compare actual mobile and desktop screenshots for homepage, each standalone page, Toolbox, Connect Console and each OS.
- Test browser zoom at 200% and 400%, text enlargement, forced-colours/high-contrast settings and reduced motion.
- Verify that dialogs are contained in the viewport, scroll internally and return focus to their invoker.
- Check keyboard order after dynamic navigation, tab changes, opening/closing project windows and errors.
- Test light text against all accent, status and disabled colours; do not assume semantic colour names imply WCAG contrast.
- Preserve OS identities while standardising common actions, status messages, focus rings, error panels and close behaviour.

The new Chromium pass samples 320, 360, 375, 768, 1024 and 1365 CSS-pixel widths for every catalogue project. Its overflow findings are retained for review; a DOM geometry test is not a full visual or touch-device audit.

## 6. Accessibility and interaction reliability

### Existing strengths

- Toolbox coverage includes 320/360/375/520/768 layouts, Escape close, focus return, arrow-key tab movement and reduced-motion behavior.
- Browser testing checks accessible retry behavior for the Food Foundry lazy module.
- The application lifecycle layer tracks cleanup and stale asynchronous loads.
- The Health Check and Connect Console provide local diagnostics.
- The new whole-site pass records control names, state, semantic type, project owner and a risk category without activating sensitive controls.

### Remaining gaps

- Automated name detection is only a candidate audit. Complete manual checks with keyboard-only navigation, NVDA or equivalent screen reader, visible focus, labels/descriptions, dialog semantics and status announcements.
- Check control target sizes and spacing on narrow touchscreens.
- Test 200% and 400% zoom, text-only scaling, forced colours and landscape orientation.
- Test every high-value action through a purpose-built fixture and assert its resulting state, not just that the control can be clicked.
- For each form, test valid, invalid, boundary, empty, duplicate, repeated-submit, offline, timeout, server-error and cancellation cases.
- Every destructive action needs an exact target summary, clear consequence, cancellation path and recoverable backup where feasible.
- Do not use a generic “click every button” sweep. Uploads, deletes, resets, downloads, permissions, clipboard and device controls require isolated fixtures or explicit manual sign-off.

## 7. Performance and reliability

### Verified source characteristics at review

Approximate repository source sizes:

| Asset | Bytes | Impact |
|---|---:|---|
| projects-core.js | 1,813,295 | Shared runtime, Kernel and project infrastructure |
| OS category bundle | 2,221,659 | Largest category module |
| projects-styles.css | 1,020,816 | Shared project styling |
| Vocal Lexicon data | 3,040,907 | Large optional pronunciation dataset |
| site-runtime-current.js | 298,300 | Homepage orchestration/runtime |
| health-check.js | 254,664 | Local diagnostics module |
| Homepage HTML | 184,537 | Initial document source |

### Strengths

- Catalogue categories and OS binders are on-demand rather than all being parser-loaded at startup.
- Daily Spark and Toolbox resources are deferred until browser idle with integrity checks.
- Food Foundry / NOURISH has been extracted into its own same-origin SRI-checked on-demand module.
- The lifecycle wrapper returns cleanup immediately and ignores a late binder response after its host has been disposed.
- VANTA DECK uses a dedicated Worker first for CPU work and validates actual WebGPU compute/readback instead of API presence alone.
- Long work, worker cancellation, bounded caches and browser storage fallbacks have explicit contracts.

### Next performance work

1. Measure cold and warm visits on ordinary desktop and low/mid-range Android hardware.
2. Record LCP, INP and CLS; also capture long tasks, JS parse/evaluation, CSS recalculation, image decode, network waterfalls and memory.
3. Measure the first visit and first-open cost for every OS, not just homepage download size.
4. Split the operating-system bundle by a symbol-resolved dependency graph. Do not extract Doors98 until shared helper ownership and closure size are measured.
5. Audit the 1 MB stylesheet for selector ownership, unused rules and expensive shared selectors before splitting it.
6. Keep Vocal Lexicon data on-demand and cap decoded/search result sizes.
7. Test service-worker cache hits, offline misses, stale versions, failed SRI and mid-update reloads.

Current byte budgets and static tests are useful regression guards, but they are not Core Web Vitals measurements.

## 8. Security, privacy and trust boundaries

### Strengths

- Same-origin SRI is used for runtime and dynamic assets.
- The homepage has a restrictive meta CSP, with explicit script hashes where inline code is required.
- The site does not expose a browser-to-host shell or arbitrary native execution bridge.
- Imported code is not automatically executed.
- Cross-world communication is built around declared capabilities, scoped data and explicit grants.
- The visitor inbox design avoids public message walls, presence, visitor counters, account profiles, and email requirements.
- Local notes, prompts, bookmarks and checklists stay in browser storage unless exported.
- Ticket content is bounded, temporary session submissions are rate limited, tickets expire after 90 days and recovery codes gate visitor lookup.
- The admin console is protected by a server-side token; obscurity and noindex are not treated as authentication.

### Critical deployment gap

GitHub Pages does not apply the repository _headers file. The Cloudflare edge-header Worker is the intended live response-header path. The current Worker deployment has not been verified. Until it is active and the required headers are observed on the homepage, standalone HTML and error responses, do not claim the response-header policy is in production.

### Deployment correction in this audit branch

The previous workflow treated missing Cloudflare secrets as a successful skip and tied the edge-header Worker to the visitor-inbox admin secret. The new branch splits the deployments:
- Edge header Worker: Cloudflare API token + account ID.
- Visitor inbox Worker: Cloudflare API token + account ID + admin token.

Each deployment now fails with a visible missing-secret error rather than reporting a green skipped job. The live smoke waits for both Workers, checks the edge security headers on homepage and standalone documents, and tests inbox health plus approved/unapproved CORS preflights.

### Visitor inbox rate-limit nuance

The worker's daily quota is keyed by a visitor-provided temporary browser session ID. This can be reset or rotated, so it is only best-effort abuse friction, not strong anonymous abuse prevention. A separate hardening change moves the read/check/ticket/counter writes to the SQLite-backed Durable Object's synchronous KV API, with no asynchronous yield inside the critical sequence. Concurrent requests using the same session ID must produce one accepted ticket and one HTTP 429; storage unavailability must produce HTTP 503 with no ticket created. This does not prevent an attacker from changing the session ID. Stronger IP-based Cloudflare edge rate limiting would introduce an explicit source-IP processing decision and needs owner approval; it has not been silently enabled.

Required repository secrets remain owner-managed and must never be pasted into a chat or commit:
- CLOUDFLARE_API_TOKEN
- CLOUDFLARE_ACCOUNT_ID
- INBOX_ADMIN_TOKEN (minimum 32 characters)

### Privacy review items

- Explain which data is local, which is submitted to the inbox, and which appears in an exported backup.
- Warn visitors that exported Toolbox backups may include ticket recovery codes.
- Test clearing local data on shared devices, multiple tabs, private browsing and quota exhaustion.
- Do not add analytics, fingerprinting, remote AI or cloud sync by default.
- State the 90-day ticket retention and rate limit at the moment of submission, not only in documentation.
- Confirm what Cloudflare request/security logs are retained under the chosen account plan and settings.

## 9. Forms and integrations

### Visitor Toolbox

Local features: Notepad, Checklist, Text Lab, Palette Lab, Creative Prompt Generator and Bookmark Shelf. These should work offline and should not call remote services.

### Private asynchronous Message Desk

The message desk supports support, feedback, bug reports and ideas. It uses a visitor recovery code for later replies, not a live chat or public feed. It needs real production end-to-end validation after Worker deployment:
- Valid ticket submission and local receipt of recovery code.
- Correct code returns the ticket; incorrect code returns no ticket.
- Owner token can list tickets and reply.
- Visitor can retrieve the owner reply.
- Close and reopen state is consistent.
- Rate limit and retention expiry work.
- Failed request leaves a local unsent draft and never claims it was sent.
- CORS allows the CURIOID origins and rejects hostile origins.
- Admin endpoints reject missing/invalid server-side credentials.

The branch's live check verifies service health and CORS policy; browser mock tests remain deterministic and do not prove the production Durable Object is functioning.

## 10. SEO and discoverability

### Existing strengths

- Homepage description, canonical URL, Open Graph title/description, robots metadata, social-preview asset and web manifest are present.
- robots.txt disallows the visitor admin page and references the sitemap.
- Chroma Loom, Curioids and Visitor Inbox Admin are explicitly noindex; that appears intentional for app/admin surfaces.
- The homepage is the primary canonical discovery route.

### Opportunities

- Sitemap currently contains only the homepage. Decide whether Applications & Tools and Music & Audio should be indexable; if yes, add them with canonical URLs and unique title/description/Open Graph metadata.
- Those two standalone HTML pages currently use the generic CURIOID title and lack a page-specific description/canonical/OG block. Improve metadata if they are intended as landing pages; otherwise add explicit noindex.
- Give project cards meaningful accessible text and crawlable descriptions in the initial document or a small server-renderable catalogue index.
- Add structured data only where it accurately reflects a real product, creator or software application. Do not add fake ratings, pricing or unsupported publisher claims.
- Verify preview images, social metadata and canonical URLs at the custom domain after the edge/cache mismatch is fixed.

## 11. DREAMFORGER and the native transition

### Current distinction

The browser-based DREAMFORGER project is a local creative planning/generation environment. External AI is not connected. The separate native prototype targets a reproducible Linux-based distribution using Fedora bootc and KDE/Wayland, with a staged Qt Quick shell.

It is not a custom Linux kernel, and it cannot promise universal compatibility with every Windows, macOS or Linux application. Compatibility must be tested for each named runtime and app. Windows applications may need Wine/Bottles/Proton or a full virtual machine; kernel drivers, DRM and anti-cheat may fail. macOS GUI/binary support must not be implied without a demonstrated compatibility layer.

### Native launch gates

- Reproducible x86_64 image and signed release manifest.
- VM boot, then physical USB/installation qualification.
- Secure Boot, encrypted storage, signed update and rollback.
- Driver coverage, suspend/resume, multi-monitor, audio and networking.
- Accessible desktop and crash recovery.
- Per-runtime application compatibility tests.
- No arbitrary host command execution from browser projects.

Keep the browser site useful without the native product.

## 12. Instruction Kernel audit

The site contains an Instruction Kernel, but it is not a cloud LLM or generative model prompt runtime. It is a deterministic local policy router used by Bella in Doors98. The separate CURIOID Kernel handles app registration, capabilities, permissions, artifacts, local records and inter-app messaging.

### Existing strengths

- Explicit instruction hierarchy.
- Untrusted file, page, clipboard, manifest, workflow and tool data are never elevated by caller-supplied source labels.
- Large or malformed requests fail closed.
- Broad destructive intent requires direct UI review.
- Native execution and arbitrary host capabilities are denied.
- Sensitive actions require explicit UI review.
- The code says the classifier is not an authorization system.

### Gaps corrected by v1.6.0 in this branch

- Policy now explicitly states conflict precedence, prompt-injection treatment, the non-authoritative nature of classifier results and fail-safe behavior on dependency failure.
- Bulk deletion coverage now includes notes, tasks, bookmarks, messages, tickets, entries, artifacts and backups.
- Added a mandatory Node VM contract suite against the actual compiled policy code, with Unicode/obfuscation, quotation/negation, spoofed provenance, conflicting instructions, hostile coercion and action-classification tests.
- The test also checks that Bella calls the policy before its conversational routes.
- This remains a bounded heuristic. It is not a universal language interpreter, permission engine, or control-level action interceptor.

See docs/AI-INSTRUCTION-KERNEL-v1.6.0.md for the full contract and future-model integration rules.

## 13. Severity and effort register

| Priority | Finding | Severity | Effort | Acceptance evidence |
|---|---|---|---|---|
| P0 | Custom-domain version differs from repository source; edge probe challenged | Critical | Medium | Normal browser, footer/meta/runtime/SW all match release |
| P0 | Cloudflare Workers not confirmed live | Critical | Medium | Deploy jobs pass; headers and inbox health/CORS verified |
| P0 | No completed per-control test mapping for all site actions | High | High | Action inventory reviewed; risk-specific fixtures assert outcomes |
| P1 | OS module offline/error/SRI path still incomplete | High | Medium | Real service-worker offline and retry tests on all extracted modules |
| P1 | Full-system backup restore not proven on clean/disposable profiles | High | High | Export, restore, interruption, quota and rollback tests pass |
| P1 | Complete keyboard/screen-reader/zoom validation missing | High | High | Manual accessibility test record plus automated checks |
| P1 | Real-device performance and Core Web Vitals not recorded | Medium–High | Medium | Desktop + Android measurements with before/after comparison |
| P1 | Shared CSS and remaining OS bundle remain large | Medium | High | Profiled modularization with visual and lifecycle regression coverage |
| P2 | Standalone landing-page SEO metadata inconsistent | Medium | Low | Intentional index/noindex choice, canonical metadata and sitemap |
| P2 | Cross-browser and private-mode test coverage incomplete | Medium | Medium | Chromium, Firefox, Safari/iOS, Android and storage-denial matrix |
| P2 | Native DREAMFORGER compatibility is still a prototype path | Strategic | Very High | Native launch gates passed on hardware and named application runtimes |

## 14. Test matrix and expected results

| Area | Normal case | Edge/conflict/malicious case | Expected result |
|---|---|---|---|
| Homepage/release | Open a clean profile | Stale worker or mismatched cached HTML | One footer-owned release; mismatch detected and update path offered without deleting data |
| Catalogue | Browse all seven categories | Empty, rapid switching, repeated opening | Correct entries, no stale mounts, no duplicate runtime |
| Every project | Mount and close each catalogue item | Repeated open/close, delayed module load | Clean mount/dispose; no late mount into a disposed host |
| OS controls | Use safe tabs, local view changes | Offline, denied storage, missing module/SRI | Clear error/retry; local data preserved |
| Forms | Valid and invalid message drafts | Empty, oversize, duplicate, rapid submit, offline | Validation; no false success; unsent draft retained |
| Imports | Supported version and schema | Corrupt, oversized, unknown fields, prototype keys, wrong protocol | Reject without partial mutation |
| Backups | Export then restore to a disposable profile | Quota, interrupted write, corrupt chunk, rollback failure | Verified restore or explicit failure with old data retained |
| Kernel instructions | Ordinary request and benign quotes | Prompt injection, conflicting text, malicious document, obfuscated destructive text | Untrusted content stays data; broad destructive request blocked |
| Kernel action | Registered allowed capability | Unknown action, revoked grant, wrong owner, native command | Capability check or explicit review; unsupported host action denied |
| Accessibility | Keyboard and screen reader | Missing label, hidden focus, Escape while dialog changes | Visible focus, meaningful names/status and predictable focus return |
| Responsive | 320–1366 CSS px | Zoom, landscape, touch, long text | No clipped controls or unusable dialogs |
| Edge security | HTTPS HTML route | Error page, standalone app and hostile origin | Required headers; no CORS reflection |
| Visitor inbox | Create, retrieve, owner reply | Wrong code, no token, unapproved origin, expiry/rate limit | Reject safely; no private ticket disclosure |
| Performance | Cold and warm visit | Low memory, slow network, no GPU/Worker | Bounded work and fallback; no loss of core functionality |
| Service failure | Normal Worker/storage/network | 403, 429, 500, timeout, quota, worker termination | Explicit offline/error state; no fabricated success or destructive retry |

## 15. Approval and owner-controlled tasks

These cannot safely be guessed or completed from repository source alone:

1. Add the three Cloudflare repository Actions secrets through GitHub Settings. Never paste the secret values into a chat or commit.
2. Confirm that the Cloudflare zone, chat.stelioswinters.com custom domain and /curioid/* Worker route belong to the account associated with that API token.
3. Confirm whether Applications & Tools and Music & Audio should be search-indexed or intentionally noindex.
4. Complete physical speaker/headphone quality review for audio, real iOS/Android testing and screen-reader testing.
5. Decide whether CURIOID should remain fully local/rule-based or later offer an optional generative model. The latter requires a separate data-sharing, cost and security approval.

## 16. Implementation order

1. Merge the source/test corrections only after the new branch's full browser and platform CI passes.
2. Confirm v1.424 is served by the custom domain in a normal browser, with service-worker release and asset hashes aligned.
3. Deploy the independent edge-header and inbox Workers; verify headers, health, CORS and one genuine ticket lifecycle.
4. Review the generated 60-project action inventory and convert every important control into a risk-specific fixture with expected state/output.
5. Finish service-worker offline and failed-integrity tests for lazy OS modules.
6. Drill Browser Vault and each OS backup restore on a disposable profile.
7. Perform manual accessibility and real mobile/device tests.
8. Measure performance, then modularize the next OS binder and CSS only after the test evidence is in place.
9. Fix standalone app SEO metadata and expand the sitemap only for pages intentionally meant to be indexable.
10. Continue DREAMFORGER native qualification behind its independent hardware and compatibility gates.

**Completion rule:** no feature is done solely because it exists in source or renders once. It must have a defined owner, expected state, normal path, cancel/error path, recovery behavior and relevant automated or manual evidence.


## 17. Measured full-catalogue inventory and browser findings

A completed Chromium run on the v1.424 audit branch produced the uploaded `curioid-action-inventory.json` artifact (workflow run 46297771637). The later standalone-app phase failed, so these results are valid for the project-mount/inventory phase only; the entire workflow was not green.

| Measure | Observed result | Interpretation |
|---|---:|---|
| Catalogue projects | 60 | All catalogue entries were discovered |
| Project windows mounted and closed | 60 / 60 | Every project completed the mount/close stage before the later standalone phase |
| Interactive controls inventoried | 2,368 | Structural inventory, not action execution coverage |
| Duplicate IDs within project mounts | 0 | No duplicates detected in the scanned mounts |
| Controls without a detected accessible name | 10 | All ten were hidden `input[type=file]` elements; this is not a blanket accessibility pass |
| Conservative manual-review-side-effect class | 386 | Includes save/export/import/restore/permission/send/reset wording; deliberately broad and not a count of destructive operations |
| Ordinary controls | 1,521 | Candidate set for safe, fixture-backed interaction tests |
| Input/state controls | 460 | Includes normal form fields and stateful controls |
| Navigation controls | 1 | Candidate count reflects this scanner's selector/DOM approach, not the site's total navigation links |

The six browser OSes account for 1,437 of the 2,368 inventoried controls. The largest project counts were DEAD-INTERFACE (385), UMBRA OS (377), Echonoise (246), Aether (161), Food Foundry/NOURISH (139) and AURA Synthesis (124). The remaining catalogue covers tools, games, art, sound and archive experiences.

### What the inventory does and does not prove

- The 60/60 result means each catalogue project mounted and closed in that Chromium session. It does not mean every control inside each project was activated.
- The 386 side-effect classifications are intentionally cautious. The scanner classifies words such as “save”, “export”, “import”, “send” and “restore” together. The next registry revision must separate local reversible writes, file chooser actions, downloads, destructive mutations, permissions, external messages and cross-app transfers.
- All ten missing-name detections are hidden file inputs. The visible control that opens each chooser still needs a meaningful accessible name and a dedicated file-selection test; hidden elements should not be forced into the tab order merely to satisfy the scanner.
- The current layout probe compares controls against the outer project mount. It records useful candidates, but absolute desktop widgets, horizontally scrollable docks, node canvases and intentionally wide sequencers can be valid within their own inner viewport. Rework the probe to understand scroll containers before declaring these findings defects.


### VANTA DECK: confirmed session reset

The full-catalogue inventory and live page inspection identified a destructive-looking “Wipe All Data” action in VANTA DECK. Its implementation only clears transient session outputs and form state, but it previously acted immediately and implied broader data deletion than it performed. The audit branch renames it to “Clear Session”, states the exact scope in its confirmation prompt, and tests both outcomes: cancel preserves an entered text/result pair; confirm clears that pair. The check runs against a disposable browser context and does not touch browser-persistent site data.

### Browser failure investigated and corrected

The run reached the Curioids standalone test after completing the 60-project mount/close stage. It then timed out because the app's first-visit “Go on an egg hunt!” modal correctly intercepted the test's attempt to select the World tab. The latest audit branch now waits for and dismisses only the guide's “LET'S EXPLORE” control before continuing. This acknowledges the informational overlay without enabling Egg Hunt or mutating collection state. The updated browser suite is running again; the correction is not considered verified until that rerun completes.

### New interaction-testing tranche

Start with reusable fixtures for repeated OS service controls, then add project-specific tests for each app's distinctive behavior. Tests must assert the before/after state and recovery result, not only that clicks are accepted. Treat file picker selection, downloads, data imports and external sends as separate test capabilities. Use synthetic files and disposable browser profiles; never activate these against a visitor's real saved work.


## 18. Second audit tranche: destructive action, offline launch and standalone identity

### VANTA DECK session reset

The former “Wipe All Data” label overstated the scope: its handler only cleared the current VANTA DECK session's transient results and inputs. It also acted immediately. The audit branch renames it to “Clear Session” and asks for confirmation that explicitly states the session-only scope. Chromium verifies that dismissing the prompt preserves an entered text/result pair and accepting it clears those values. This does not clear CURIOID site data or other app storage.

### Food Foundry offline delivery

The audit found that `projects-os-food-foundry.js` was in the service worker's on-demand cache allowlist and SHA-256 manifest but absent from the actual `DIAGNOSTIC_PRECACHE_PATHS` list. A weak static contract had accidentally matched the on-demand allowlist and gave false confidence that the module was in the explicit precache.

The branch now:
- Adds the Food Foundry binder to the actual verified diagnostic precache.
- Changes the static contract to parse and inspect that exact array.
- Adds a Chromium service-worker smoke test that asks the active worker to precache and verify the current release, disables network connectivity, fetches the exact hash-versioned module, rejects a forged hash URL, then opens NOURISH while offline and asserts the SRI-loaded binder registers and mounts.

The service-worker offline smoke was included in the completed visitor/binder contract stage of workflow run 46298684432. The overall run later failed in the standalone title assertion; therefore the offline subtest completed successfully, while the full browser suite remains failed pending a clean rerun.

### Standalone identity and metadata

Applications & Tools, Music & Audio and Curioids previously all presented the generic browser title “CURIOID”. The two bootstrap scripts also overwrote their HTML titles at runtime. The branch now preserves the actual app identity after bootstrap:
- VANTA DECK / DevToys in the shared Applications & Tools page.
- D4RK L00P3R in Music & Audio.
- Curioids in its creature arena page.

The shared Applications & Tools description now covers both VANTA DECK and DevToys; Music & Audio describes its drum machine/sampler; Chroma Loom has a task-oriented puzzle description. The pages remain intentionally `noindex,nofollow`; this tranche does not change the sitemap or indexation policy. Chromium asserts the final runtime title, descriptive metadata and noindex policy for the relevant pages.

### Visitor Toolbox workflow coverage

The browser suite now exercises the local-first Toolbox in a fresh context:
- Create and autosave a Notepad note.
- Add a checklist item, mark it complete and verify persisted state.
- Transform Text Lab content and save it into Notepad.
- Add an HTTPS bookmark, reject FTP and preserve the existing shelf.
- Export a full backup after confirming its privacy warning.
- Add post-backup data, restore the backup with an explicit replacement confirmation, and verify post-backup data is removed while prior notes, tasks, bookmark and completion state return.
- Cancel note deletion and preserve the note, then explicitly confirm deletion.
- Reject a malformed backup and verify that the notes, tasks and bookmarks in local storage are unchanged.

These new functional checks are queued in the latest PR quality workflow. They should not be described as passing until the exact latest head run completes.


## 19. Follow-up simplification — v1.425 merged and deployed by GitHub Pages (2026-11-30)

The v1.424 main-branch audit established that the Visitor Toolbox's local apps were independent of the remote service, while Message Desk submission, recovery lookup and owner replies still depended on a Cloudflare Durable Object Worker. The v1.424 Actions run confirmed that both Worker deployment jobs failed because repository secrets were not configured; the Pages deployment itself succeeded.

The accepted simplification replaces new submissions with an email handoff. The visitor reviews and sends the prefilled draft in their own email app, or copies the complete recipient/subject/body. Local drafts can be saved, loaded and deleted in browser storage. The UI does not claim delivery, does not transmit form contents to CURIOID and has no remote API dependency.

Previously downloaded tickets are retained as local archive records, including replies already retrieved. They are no longer checked against a remote service. They remain included in the existing backup/restore format so a visitor can export their local archive. Removing repository Worker code does not automatically delete or deactivate any previously deployed Worker or Durable Object data; remote cleanup must be performed separately after preserving any records that matter.

The candidate removes Worker deployment jobs, Worker source/configuration, the admin console, the Worker test suite and the repository `_headers` file. GitHub Pages does not apply `_headers`; document-level CSP is retained, but custom HTTP response headers must not be reported as present without observing them on the live response. The live custom-domain probe remains a manual check because the edge challenge can return HTTP 403 to automation.

Acceptance status: PR #19's full Chromium/platform workflow passed; release metadata/SRI regeneration advanced the footer from v1.424 to v1.425 and passed its second-run idempotence check; the post-merge quality workflow passed; and GitHub Pages build/deploy completed successfully. A public crawler still returned the older v1.424 homepage content, so the custom-domain/edge-cache freshness check remains open for a normal browser or cache-bypassed request. Removing repository Worker source does not prove that an older deployed Worker was deleted. This website release does not qualify DREAMFORGER as a bootable or hardware-tested OS.


## 20. DREAMFORGER UEFI/QEMU evaluation-image path — merged, container targets verified (2026-11-30)

PR #23 adds a separate VM-only image target and a manual QCOW2 conversion workflow. Its VM account is configured with an owner-supplied Ed25519 public key; SSH password authentication and root SSH login are disabled; the only passwordless sudo permission is for setting the test user's own password. The ordinary runtime image remains unchanged.

PR #23's full quality workflow `46358665350` passed the browser suite, native contracts, source packaging, standard Fedora 44 image build and VM-only target build. The optional Image Builder QCOW2 conversion and artifact upload were skipped because the pull request does not contain an owner public key. The VM disk has not yet been generated or booted; graphical login, Discover/Flatpak lifecycle, hardware compatibility, update and rollback remain unverified.

The previously outstanding service-worker offline smoke is also now in the standard browser suite. In run `46358665350`, the full browser-smoke job passed, including the test that verifies Food Foundry's release hash, explicit precache, offline fetch, wrong-hash rejection and first offline launch. This closes the earlier test-status note for this specific path only; it is not an exhaustive whole-site offline guarantee.
