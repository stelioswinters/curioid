# CURIOID end-to-end audit and test plan

Status: audit plan and acceptance contract  
Baseline: v1.423 source on main; custom-domain deployment not independently verified  
Date: 2026-11-29

## 1. Product and audience review

CURIOID's strongest positioning is a local-first creative playground: immediately usable experiments, small games, visual and audio tools, six independent desktop-style environments plus Sandbox OS, and useful visitor tools that do not depend on a busy community.

Primary audiences:
- Curious visitors who want a quick, low-friction experiment.
- Players looking for small browser games.
- Artists, musicians and makers exploring creative tools.
- Power users who enjoy desktop metaphors, local workspaces and app ecosystems.
- Returning visitors who want saved work and familiar shortcuts.

Product risks:
- Breadth can make the first visit feel overwhelming.
- Seven OS choices and dozens of projects create discovery/navigation load.
- The site can be mistaken for a conventional social platform or a real general-purpose native OS.
- Local-only storage can be mistaken for cloud backup.
- A rich desktop UI can conceal useful projects from casual/mobile visitors.

Preserve the distinctive visual identity. Improve orientation, not homogenization.

## 2. Severity-ranked findings

| Severity | Finding | Evidence / impact | Recommended action |
|---|---|---|---|
| Critical | Custom-domain release parity unresolved | Public crawl shows v1.422 while main source is v1.423; edge challenge prevents independent verification | Resolve normal-browser release, runtime, SW and asset identity before next public release |
| High | Visitor inbox production deployment skipped | Cloudflare secrets absent; Message Desk remote service not verified | Configure secrets privately, deploy, test health/CORS/ticket/reply/recovery |
| High | Full control-level coverage incomplete | Inventory counts are not action coverage; most controls have no semantic test contract | Build action registry and test by risk class |
| High | OS category still ~2.22 MB | Food Foundry extracted; Doors98 remains dominant | Symbol-resolved dependency graph before further extraction |
| High | Shared project CSS ~1.02 MB / ~8.7k rules | Broad style recalculation and unused CSS risk | Selector ownership, coverage and visual regression before splitting |
| High | Backup/restore failure drills outstanding | Browser Vault has recovery mechanisms but no full disposable-profile drill evidence | Quota, interrupted restore, corrupt chunk and rollback tests |
| Medium | Mobile and assistive-tech manual QA incomplete | Chromium covers five Toolbox widths and responsive homepage checks; not full device/AT certification | Manual keyboard, screen reader, touch, zoom and iOS/Android passes |
| Medium | SEO/content clarity can improve | Broad catalogue and desktop metaphors need clearer entry points | Add concise category descriptions, project use cases and accessible metadata |
| Medium | Error-state consistency | Local tools and remote Message Desk have different failure modes | Standardize loading, offline, retry, saved, unsent and error language |
| Medium | AI kernel not present as a general app runtime | Only explicit AI prompt found is GitHub Actions issue summarizer | Keep AI kernel as proposal until owner confirms any private/deployed prompt |
| Low | Release history and activity hierarchy | Live release notes show multiple version contexts | One release authority and consistent release-note labeling |

## 3. Non-breaking improvement principles

- Keep project IDs, data stores, artifact types, OS identities and existing integration contracts stable.
- Do not delete features to improve performance without explicit approval.
- Keep local-first functions available without remote services.
- Keep network/AI features opt-in and disclose data transfer.
- Do not equate browser iframe isolation with a native security boundary.
- Never auto-activate destructive, external, permission, upload or download actions in generic sweeps.
- Every performance change requires before/after measurements and behavior regression tests.
- Any test using saved data must use disposable profiles or synthetic fixtures.

## 4. Semantic action inventory

Every interactive action must be registered with:
- Stable `actionId`, project/app owner and release.
- User-facing purpose and expected outcome.
- Input/output schema and state preconditions.
- Risk class: read-only, reversible, write, destructive, permission, external/network, device, or navigation.
- Fixture, setup, cleanup and restoration strategy.
- Pointer/keyboard/touch support.
- Success, validation error, cancellation, timeout, offline and quota behavior.
- Test owner and evidence artifact.

Do not infer semantics from labels alone. Do not force-click arbitrary controls.

Coverage is measured as:
- inventoried actions / total discovered actions;
- tested actions / inventoried actions;
- positive paths / negative paths / cancellation paths;
- keyboard and touch coverage;
- test failures and unclassified actions.

## 5. Full application and OS test layers

### Layer A — Repository and release integrity
- All local resources resolve.
- HTML/CSP/SRI/service-worker manifest agree.
- Release script is deterministic and idempotent.
- No stale or duplicate deployment workflow ownership.
- One authoritative version marker.
- Source archive contains deployable source, excludes private data and test artifacts as intended.

### Layer B — Homepage and discovery
- First paint and usable shell with optional scripts blocked.
- Search empty, exact, partial, tag, Unicode, punctuation and no-result paths.
- All category cards, featured carousel and project counts.
- Sidebar collapse/expand, category return and command palette.
- Notification panel, keyboard shortcuts, focus return and Escape.
- 320, 360, 375, 414, 560, 768, 900, 1024 and desktop widths.
- 200% zoom, text scaling, high contrast and reduced motion.
- No horizontal page overflow or inaccessible hidden controls.

### Layer C — Every project window
- Inventory all project IDs and confirm each maps to exactly one expected project.
- Open every project at least once; assert title, mount and no runtime/page errors.
- Close every project; assert resource counts return to baseline.
- Repeat open/close at least 10 times for lifecycle-sensitive apps.
- Reopen after failure, reload and offline transitions.
- Verify project windows do not leak audio, timers, workers, observers, object URLs or event listeners.
- Check responsive geometry at compact phone and desktop sizes.
- Preserve per-project storage and visual identity.

### Layer D — All seven operating systems
For each OS:
- Cold launch, warm launch, minimize, maximize, move, resize, snap, fullscreen, restore and close.
- Start/menu, taskbar, launcher, settings, file manager, search and management.
- App launch/close and resource disposal.
- Preferences survive reload and do not overwrite concurrent-tab changes.
- Storage failure, quota exhaustion, malformed data and migration.
- Permission denied, revoked, unavailable and stale permission.
- Import/export validation, collision, duplicate, large file and cancellation.
- OS-specific keyboard shortcuts and accessibility labels.
- Browser zoom, touch, reduced motion and responsive window bounds.
- Offline cache, failed chunk, retry and stale late response.
- Verify the full catalogue remains registered synchronously even when a binder is lazy-loaded.

### Layer E — Visitor Toolbox
- Launcher open/close, tabs, focus and keyboard arrow navigation.
- Notepad create/edit/rename/delete, autosave, reload and storage-full behavior.
- Checklist add/toggle/reorder/delete and persistence.
- Text Lab transform, copy, validation and transfer to Notepad.
- Palette selection/copy and malformed state recovery.
- Prompt generation and deterministic UI invariants.
- Bookmark add/edit/remove, URL scheme rejection and import limits.
- Full backup export/import, corrupt schema, oversized file, rollback and no partial state.
- Message Desk offline draft, service health failure, duplicate submit, timeout, recovery code, correct/incorrect code, reply, close/reopen and expiry.
- No false delivery state while offline or when backend is absent.

### Layer F — Standalone apps and documents
- Applications & Tools, Chroma Loom, Curioids, Music & Audio return HTTP 200.
- Direct deep links and reload at each app hash.
- CSP/SRI and boot failure states.
- Keyboard, pointer, touch, reduced motion and mobile viewport.
- App-specific save/export and audio/device permission paths.
- No hidden reliance on homepage-only globals.

### Layer G — Storage, offline and recovery
- Browser Vault backup on clean disposable profiles.
- Interrupted backup and restore, quota pressure, malformed metadata, missing store, corrupt chunk, duplicate IDs and stale snapshots.
- Restore rollback and independent read-back.
- Cross-tab locks, contention, abort, tab close and stale tab.
- Service-worker update waiting, activation, rollback and cache cleanup.
- Offline startup, offline first-open for lazy OS module, network recovery and integrity failure.
- Preserve unsaved work on every failure.

### Layer H — Security, privacy and integrations
- DOM XSS sink tracing for text, HTML, URL, CSS, attributes and SVG.
- postMessage origin/source/schema checks and replay protection.
- iframe sandbox and Permissions Policy expectations.
- CSP, SRI, MIME sniffing, referrer policy and frame embedding behavior.
- Import path traversal, symlink, zip bomb and oversized data.
- No arbitrary shell, filesystem or network capability for browser apps.
- No secret values in client assets, logs, diagnostics or issue comments.
- Real CORS and response-header checks from a non-CI browser.
- No analytics/cloud sync without opt-in and clear disclosure.

## 6. Fault-injection matrix

| Fault | Expected behavior |
|---|---|
| JS chunk 404 / timeout / SRI mismatch | Accessible error, retry, no broken OS registration |
| Lazy module completes after close | No bind into disposed/replaced host |
| IndexedDB unavailable | Clear capability warning; no false save |
| LocalStorage quota exceeded | Preserve editor buffer; explain export/recovery |
| Web Locks unavailable | Fail closed for unsafe cross-tab mutation |
| Network offline | Local features continue; remote message remains draft |
| Remote service 5xx / malformed JSON | No false success; bounded retry |
| Permission denied/revoked | Feature disabled gracefully; no repeated prompt loop |
| Clipboard unavailable | Selectable output fallback |
| Download blocked | Keep source data and show manual export path |
| Worker crashes | Terminate, release resources, preserve main UI |
| Corrupt backup | Reject before mutation; preserve existing state |
| Concurrent tab writes | Serialize or reject stale revision; no lost update |
| Reduced motion enabled | No essential behavior depends on animation |
| Browser storage eviction | Recovery warning; no promise of permanent persistence |

## 7. AI instruction kernel tests

Use `docs/AI-INSTRUCTION-KERNEL-AUDIT.md` as the proposed contract. Required tests cover instruction precedence, prompt injection, fake roles, secret exfiltration, tool misuse, malicious URLs, HTML/script output, oversized input/output, Unicode controls, model outage, duplicate workflow events and comment API failure.

The current repository does not establish a general visitor-facing AI runtime. Do not claim these tests are passing until an actual model integration and validator exist.

## 8. Performance evidence and budgets

Current source contracts:
- Initial homepage HTML <= 200 KiB.
- Essential shared runtime <= 340 KiB.
- Daily Spark and Visitor Toolbox load after DOM-ready/idle with a bounded fallback.
- Food Foundry/NOURISH binder moved out of the 2.22 MB OS bundle.

These are request/source budgets, not measured Core Web Vitals.

Measure:
- Navigation response, FCP, LCP, INP, CLS.
- JS parse/evaluation, long tasks and long animation frames.
- CSS style recalculation and layout.
- Memory and resource counts after open/close.
- Cold and warm cache, offline and slow-network.
- Low/mid Android and ordinary desktop.

No performance win is accepted if it breaks app launch, interaction, accessibility, offline use or recovery.

## 9. Release and deployment gates

A release may be called live only after:
1. Main source commit and CI conclusion are recorded.
2. GitHub Pages deployment succeeds.
3. Homepage footer, metadata, runtime, Health Check and service-worker release IDs agree.
4. Runtime and module integrity hashes match exact served bytes.
5. Standalone documents return HTTP 200.
6. Custom-domain verification succeeds in a normal browser when automated probes are challenged.
7. Cloudflare services are confirmed deployed and exercised, not merely skipped.
8. Any unresolved issue is listed with owner, severity and next test.

## 10. Next implementation order

1. Reconcile v1.423 repository source with custom-domain live version.
2. Finish Food Foundry offline service-worker test; its browser failure/retry/close-late test is now in the latest source test suite.
3. Deploy and verify Cloudflare Message Desk and response-header services.
4. Add semantic action registry; begin with website controls, Toolbox, standalone apps and OS management.
5. Execute all 60 project mount/close paths, then every registered safe action.
6. Complete disposable-profile backup/restore drills.
7. Resolve DOM sinks and postMessage trust boundaries.
8. Measure performance on real low/mid hardware.
9. Build OS dependency graphs; only then split Doors98 or other binders.
10. Confirm whether an additional private AI kernel exists before claiming the AI audit complete.
