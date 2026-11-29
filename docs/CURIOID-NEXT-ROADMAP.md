# CURIOID next engineering roadmap

Baseline: production Health Check supplied for v1.412 on 2026-11-29. These priorities are driven by observed diagnostics, not invented visitor telemetry.

## P0 — Deployment and shared community infrastructure

- Apply response security headers at the CDN/origin boundary; the repository header rules exist but the live response does not currently return those headers.
- Deploy the shared, anonymous Community room through a Durable Object. Keep all visitors distinct from people actively chatting, expose only temporary guest labels, and cap message size, rate and history.
- Keep the single GitHub Actions workflow and add explicit deployment/contract checks rather than creating duplicate workflows.
- Re-run the live deployment contract after every release and verify the service-worker release, cache manifest and published SRI pins agree.

## P1 — Recovery before expanding storage

- Produce and verify a full-system Browser Vault recovery backup. The v1.412 diagnostic found four individual OS backups but no verified full-system backup.
- Run restore drills against a disposable profile: missing records, interrupted writes, quota exhaustion, stale tabs, corrupt JSON, failed imports, and rollback after an interrupted restore.
- Keep legacy source records intact until a full restore and rollback have been verified. Preserve export access when storage is denied or read-only.
- Extend the existing storage repository boundary gradually; do not create a second Exchange, Kernel, backup or permission store.

## P1 — Reduce startup and interaction stalls

- Profile the 2.39 MB operating-systems category bundle and its measured 1.7-second load. Split independent operating-system implementations into smaller verified modules without changing project IDs or lazy-launch behavior.
- Trace the 487 ms long task and 500 ms long animation frame to their actual scripts before moving work. Move bounded compute to Worker/WASM where the feature and data contract support it.
- Add task scheduling, cancellation, progress, memory ceilings and disposal to every heavy worker path. Keep WebGPU optional and retain Canvas/WebGL/WASM fallbacks.
- Measure real browser field behavior after each change. Keep local navigation timings distinct from field Core Web Vitals.

## P2 — Control and accessibility audit

- Review the 766 reported accessibility, static wiring-evidence and consistency candidates by project family. The 760 controls without an obvious selector match are review candidates, not proven defects.
- Add stable action contracts and meaningful result-state assertions to representative high-risk workflows. Do not force-click destructive, storage, upload, download, permission, reset or navigation actions.
- Repair the six controls flagged for possible accessible names, then rerun the structural audit.
- Extend rendered checks across 320 CSS-pixel screens, portrait/landscape, 200% and 400% zoom, keyboard-only use and a real screen reader.

## P2 — Security and runtime lifecycle

- Source-review all dynamic HTML sinks individually; the current static count is an inventory, not a vulnerability verdict.
- Resolve the opaqueFrameDisposeStopsLateLoads lifecycle contract with a regression test that demonstrates late network/script completion cannot revive disposed frames.
- Validate message origin, source identity, schema, size, sequence and lifetime at every frame/Worker boundary.
- Keep strict SRI/CSP checks, and verify response headers from the actual public hostname rather than treating repository configuration as proof of deployment.

## P3 — DREAMFORGER/native platform maturity

- Keep the browser experience useful and independent while the native OS remains experimental.
- Continue the fixed application registry, typed native bridge, independent native schema validation, bounded compatibility inspection and fail-closed installer trust.
- Next native gates: reproducible build, VM boot, physical USB boot, signed update chain, secure boot, rollback/recovery, encrypted user data, suspend/resume and hardware-driver validation.
- Windows/macOS application compatibility must be proven per app/runtime, never inferred from file extensions or marketing language.

## Release quality targets

- No known broken first-party links, missing catalogue registrations or stale release/SRI/cache identities.
- No new console, CSP, Worker, IndexedDB or service-worker errors in a clean browser profile.
- No project data loss in cross-tab, crash, import, export or restore failure-injection tests.
- No keyboard trap, focus loss, text clipping or non-scrollable overflow at supported viewport sizes.
- Performance improvements must be measured on representative desktop and mobile devices; no synthetic score is presented as a real visitor conversion result.

## Explicit non-goals

- Do not require accounts, cloud sync, analytics, tracking pixels or remote AI to use CURIOID.
- Do not turn every passive visitor into a chat participant; presence and chat activity are different states.
- Do not collapse the independent operating systems into one generic UI.
- Do not ship experimental APIs without a conventional fallback and a user-visible capability state.