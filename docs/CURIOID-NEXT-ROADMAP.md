# CURIOID engineering roadmap

Updated: 2026-11-29. Candidate: v1.419. The previous live baseline was v1.414 in GitHub `main`; v1.415–v1.419 remain local release candidates until merged, published and verified from a normal browser session.

## Product direction

CURIOID is a quiet, useful creative playground first. The floating public chat/presence concept was intentionally dropped: an empty room should not make the site feel abandoned. The floating Visitor Toolbox offers tools that work immediately, whether or not another visitor is online.

## Implemented in the v1.416 source candidate

- **Visitor Toolbox:** Message Desk, private Notepad, Checklist, Text Lab, Colour Palette Lab, Creative Prompt Generator and Bookmark Shelf.
- **Private asynchronous inbox:** support, feedback, bug reports and ideas; visitor recovery codes; visitor-initiated reply checks; admin reply, close and reopen actions; 90-day retention; strict origin checks; bounded input and per-session rate limits. No live chat or public visitor counter.
- **Offline behavior:** local tools work without the inbox. Failed submissions remain clearly labelled as unsent local drafts. No fake delivery or presence is shown.
- **Toolbox cross-tool workflow:** Text Lab can save directly into Notepad, avoiding a copy/paste handoff.
- **Toolbox data portability:** export one versioned JSON backup of notes, checklist items, bookmarks, unsent drafts and saved tickets; validate schema, sizes, timestamps and bookmark protocols before restore; preserve previous local values if a multi-key write fails; clearly warn that ticket recovery codes are secrets; provide a scoped local-data reset. The session identifier is not included in backups.
- **Local privacy:** notes, tasks, bookmarks, ticket recovery codes and drafts stay in the visitor's browser unless the visitor exports or submits them. No account or email address is required.
- **Release integrity:** footer-owned version, page metadata, service worker, asset hashes, preload/runtime SRI and Health Check pins are synchronized by one idempotent release script.
- **Deployment automation:** one consolidated GitHub Actions workflow runs browser, release, storage, lifecycle, backup, feature and platform checks; creates a source artifact; and conditionally deploys Cloudflare Workers when the required secrets are available.
- **Browser Vault:** the full-system backup/restore engine is already implemented, including per-database snapshots, bounded SHA-256 chunks, full backup validation, durable verified pre-restore safety copies, a recovery journal, independent restore read-back and rollback. Backup consistency is explicitly per-resource, not an atomic snapshot of the whole browser profile.
- **Embedded application lifecycle:** host disposal signals child apps, removes frame message handlers, cancels observer work and unloads frames; late frame loads and late height messages are guarded. D4RK L00P3R and VANTA DECK dispose timers, workers and media resources.
- **DREAMFORGER integration:** the browser studio remains part of CURIOID and continues to use the host's catalogue, Kernel, Connect, App SDK and Exchange contracts rather than introducing a second platform registry.

## Automated checks added or strengthened in v1.416

- Browser contract coverage for all seven toolbox mini-apps, local persistence, colour/prompt save-to-notes, safe bookmark behavior, ticket export, owner replies, ticket closure/reopening and visitor retrieval.
- Browser contract coverage for full toolbox backup export, ticket recovery-code/reply retention, restore into cleared storage and complete local-data reset; source contracts cover schema validation, bounded imports and rollback handling.
- Worker tests for private recovery-code access, wrong-code rejection, rate limiting, CORS preflight, admin authorization, safe ticket status transitions and response data that never exposes token hashes.
- Focused contracts for embedded-frame late-load disposal and lifecycle cleanup.
- Focused source contracts for full-system backup validation, verified safety copies, restore journal ordering, per-database read-back and reverse-order rollback.

Automated source contracts are not a substitute for real-device and destructive restore drills. The full browser suite must still pass in GitHub Actions after the candidate is submitted, and the real owner/visitor inbox must be exercised after Cloudflare deployment.

## Release gates still requiring account or device access

1. Add repository secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` and `INBOX_ADMIN_TOKEN`. Never place any of them in repository files or a public report.
2. Confirm `chat.stelioswinters.com` is a Cloudflare custom domain in the intended account and that the `stelioswinters.com/curioid/*` edge route is available to the deployment token.
3. Deploy the visitor-inbox Durable Object Worker and security-header Worker. Verify the public `/health` endpoint and the actual response headers from a normal browser, not a GitHub runner behind a Cloudflare challenge.
4. Test a real visitor ticket from a clean browser profile, owner reply, wrong recovery code, correct recovery code, ticket close/reopen, expiry cleanup and the no-service local-draft path.
5. Create a fresh full-system Browser Vault backup on a disposable profile. Restore it into another clean profile and confirm the expected OS data and attachments. Inject interruption, quota and invalid/corrupt backup failures only against disposable data. Verify recovery journal behavior and restore the safety copy where appropriate.
6. Run desktop Brave/Chrome/Firefox and Android/iOS checks for mobile layout, keyboard focus, touch targets, clipboard/download prompts, offline update and service-worker recovery. A screen-reader pass remains a human QA task.
7. Complete the DOM-sink review per individual source/data path. The current counts are search leads, not vulnerability findings. Review untrusted-data provenance and contextual escaping before changing any sink.

## Performance roadmap (not claimed complete)

- The operating-systems category remains a large monolithic bundle (about 2.39 MB) and the shared project stylesheet remains large (about 997 KB). Measure actual cold/warm transfer, parse/compile, execution and memory on representative devices before optimizing.
- Split OS implementations only along real module boundaries. Preserve project IDs, catalogue registration order, application state, SRI, offline precache and cross-OS launch behavior. Do not perform a text-only split of closures that share private helpers.
- Continue profiling the reported long task and animation-frame stalls. Move bounded compute to dedicated Workers/WASM only where cancellation, limits, progress, disposal and deterministic fallback are implemented.
- Recheck CSS duplication, selector cost, font/image payload, animation wakeups and idle observers. Prefer shared primitives and reduced-motion behavior without flattening each OS's distinct visual language.
- Benchmark on a real low-to-mid-range Android device and an ordinary desktop. Do not present synthetic tests as Core Web Vitals or real visitor behavior.

## DREAMFORGER/native maturity (not claimed complete)

- Continue the native OS prototype as a separately gated build while the browser studio remains useful.
- Complete reproducible x86_64 builds, VM boot, physical USB boot, signed update and rollback chain, Secure Boot, encrypted user data, suspend/resume and real hardware-driver validation.
- Test application execution per compatibility runtime and individual app. Do not promise universal Windows/macOS/Linux binary compatibility based only on app packaging or file extensions.
- Keep the native bridge capability-scoped, schema-validated and fail-closed. Native guest isolation must be proven independently; browser iframe sandboxing is not a hardware security boundary.

## Release acceptance criteria

- One authoritative version at the homepage footer; all documents, service worker, runtime and SRI metadata match it.
- No unresolved same-origin links or required assets; standalone pages return expected HTML rather than 404/502.
- No new console, CSP, Worker, IndexedDB or service-worker errors in a clean browser profile.
- No data loss under cross-tab, crash, import, export, backup or restore failure injection.
- No keyboard trap, focus loss or horizontal overflow at supported mobile widths and zoom.
- Public Workers and response headers are verified from the real domain; no CI mock is counted as a production service check.

## Explicit non-goals

- No mandatory accounts, cloud sync, analytics, tracking pixels or remote AI for core site use.
- No live public chat or visitor counter as the default reason to open the visitor toolbox.
- No single generic OS UI replacing the existing independent operating systems.
- No unbounded background tasks or experimental API without capability detection and a conventional fallback.
