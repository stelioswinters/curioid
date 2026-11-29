# CURIOID advanced platform technology map

**Review date:** 2026-11-29  
**Principle:** use the strongest browser-native capability available, but never make a creative project depend on a feature that is missing, denied, unstable or too expensive on the visitor's device.

## Technologies worth adopting

| Technology | What it unlocks | Status and deployment rule | Best CURIOID targets |
|---|---|---|---|
| WebGPU + WGSL compute | General-purpose GPU work, parallel image/audio transforms, simulations and local inference | Limited cross-browser availability. Probe a real compute pipeline and readback; use WebGL/Canvas/WASM/CPU fallback. Do not equate `navigator.gpu` with a working compute device. | VANTA DECK, Chroma Loom, procedural art, simulations, local creative AI |
| WebCodecs in dedicated workers | Low-level frame/audio decode and encode with hardware acceleration where available | Per-codec and per-device support varies. It does not demux or mux containers by itself; keep a container library and native `<video>` / Web Audio fallback. | Screen Recorder, Video Studio, Echonoise audio tools |
| OPFS + IndexedDB | Large local project data, autosave journals, SQLite/WASM databases, durable caches and efficient random access | OPFS is origin-private and quota-managed. Synchronous access handles are worker-only. Show quota estimates as estimates, handle eviction and `QuotaExceededError`, and keep user-exportable backups. | DREAMFORGER, Aether, asset libraries, large archives |
| WebAssembly SIMD / threads | Fast portable native-like algorithms and parallel processing | Use CPU feature detection and a tested WASM module. Threading needs cross-origin isolation / SharedArrayBuffer and cannot be assumed on this static host. Keep a scalar WASM or JavaScript fallback. | Audio DSP, image filters, compression, search and simulation engines |
| AudioWorklet | Low-latency DSP and custom synthesis on the audio rendering thread | Widely available on secure contexts. Keep the worklet small, avoid allocation in the render callback, and retain ordinary Web Audio nodes as a fallback. | Echonoise, Vocal Lexicon, synth and sound-design projects |
| Prioritized Task Scheduling | Yield long work and prioritize user interactions | Feature-detect `scheduler.yield()` / `scheduler.postTask()`. Fall back to timers or idle callbacks; never let a missing scheduler block a workflow. | Catalogue indexing, import/export, diagnostics, procedural generators |
| Navigation API + View Transitions | Better SPA back/forward semantics and smoother view changes | Navigation API is Baseline 2026; older browsers still need History API fallback. Respect reduced motion and focus restoration. Cross-document transitions remain less universal than same-document ones. | CURIOID shell, project switching, command palette, workspace navigation |
| File System Access API | User-mediated open/save, folder workflows and large-file exports | Still limited availability. Use explicit pickers only after a gesture; fallback to file inputs, download links and OPFS. Never infer arbitrary filesystem paths. | DREAMFORGER Files, Chroma Loom, media and asset tools |
| WebNN | Hardware-accelerated ML inference through a browser-native graph API | Experimental and implementation-dependent. Treat it as an optional adapter, not the AI foundation. Keep WebGPU/WASM and local non-AI workflows available. | Optional local creative models, tagging, image/audio assistance |
| WebXR | Immersive spatial experiences | Candidate Recommendation and device-dependent. A progressive enhancement for future spatial rooms, never required for existing 2D use. | Curioids, spatial art rooms, experimental OS concepts |
| WebTransport | Multiplexed reliable/unreliable streams to a compatible service | W3C Candidate Recommendation Snapshot. Requires a real server endpoint and HTTP/3-capable deployment. Not useful as a replacement for local-only app communication today. | Future collaboration/sync transport, not current offline features |

## Work already added in this pass

- VANTA DECK now runs its CPU benchmark in a dedicated Worker first. Where workers are unavailable or fail, a bounded asynchronous fallback yields using `scheduler.yield()` when available and `setTimeout(0)` otherwise.
- VANTA DECK now tests more than API presence for WebGPU: it compiles a WGSL compute shader, dispatches a deterministic transform, reads the output back, validates the numeric result and destroys its temporary buffers/device. Failure is reported as an optional capability fallback, not as a site failure.
- The VANTA scan now has a single-flight guard, bounded GPU operations, finite storage-estimate handling, and `finally` cleanup so the scan control is restored after an unexpected failure.
- DREAMFORGER localStorage keys now come from one shared key registry. Clear-all, storage health, Career Suite, shell preferences, epoch handling and the future IndexedDB shadow-migration preview no longer define conflicting spellings independently.
- Browser storage acquisition is guarded against restrictive privacy modes and a throwing `localStorage` property getter. Career Suite reads distinguish unavailable storage from empty storage and retain malformed source bytes for recovery export.
- The migration preview inventories user data only. It deliberately excludes the storage epoch because it is cross-tab coordination metadata, not user workspace content. The nested DREAMFORGER service worker precaches the transitive module dependency graph used by its app entrypoints, so the new helpers remain available offline.
- Clear-all cancels its own queued shell-layout write. Delayed shell-preference writes carry the storage epoch captured when queued, preventing a stale tab or timer from recreating desktop preferences after a reset. Interrupted clears warn when partial deletion may have occurred. Their `clearing:` tombstone keeps archive, Studio, Career Suite and shell-preference writes blocked even after reload; the user must retry the confirmed clear operation before normal saving resumes.
- New automated tests cover the storage-key contract, reset and stale-write behavior, denied storage, Career Suite recovery, offline module dependencies, migration-preview non-mutation, storage accounting, merge conflicts, Web Locks, preference normalization and career-project isolation.

## Further roadmap, in implementation order

1. **Worker-first compute service:** a small shared adapter for dedicated workers, cancellable tasks, progress messages, priority yielding, bounded queues and cleanup. Projects should ask for a capability; the service selects Worker/WASM/WebGPU or a cooperative main-thread fallback.
2. **Asset and project storage service:** move large binary assets and journals to OPFS/IndexedDB behind a versioned API. Keep localStorage for tiny preferences only. Use checksummed writes, write-ahead journals, crash recovery, migration verification and explicit export/import.
3. **Media pipeline:** add WebCodecs only to the recorder/editor paths that need it. Add streaming demux/mux, codec probes, frame/audio backpressure, memory caps and cancellation. Keep standard media elements for preview.
4. **Audio engine:** move real-time DSP to AudioWorklet and WASM. Preallocate buffers, avoid garbage collection in render callbacks, meter CPU use and suspend when hidden or muted.
5. **GPU creative engine:** share WGSL kernels for image transforms, particle/simulation workloads and optional inference. Test adapter/device loss, out-of-memory, unsupported limits and numerical correctness. Retain the current renderer fallback.
6. **Unified navigation/accessibility:** evaluate Navigation API for same-origin SPA transitions and browser back/forward. Keep History API fallback, semantic focus movement, live-region announcements and reduced-motion behavior.
7. **Collaboration:** only introduce WebRTC/WebTransport after a real authenticated server/peer protocol, encryption model, offline queue and conflict semantics exist. Do not add a cloud dependency to a local-first creative app merely to use a new transport.
8. **Launch qualification:** test Chromium, Firefox and Safari paths; low-memory/mobile devices; GPU/no-GPU; private browsing/storage denial; quota exhaustion; worker failure; reload during writes; service-worker upgrades; keyboard and screen-reader flows; and offline use.

## Non-goals and safety boundaries

- No mandatory WebGPU, WebNN, WebXR, WebTransport, WebCodecs, OPFS or File System Access API dependency.
- No automatic storage eviction or deletion of user-created work to recover quota.
- No unbounded workers, GPU buffers, decoding queues or background animation loops.
- No arbitrary host-file access or native shell execution through browser code.
- No browser fingerprint collection for a remote profile. Capability reports stay local unless a visitor explicitly exports them.


## Primary technical references

- [WebGPU API and compute capability](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API)
- [WebCodecs API](https://developer.mozilla.org/en-US/docs/Web/API/WebCodecs_API) and [video container demuxing/muxing notes](https://developer.mozilla.org/en-US/docs/Web/API/WebCodecs_API/Video_processing_concepts)
- [Origin Private File System](https://developer.mozilla.org/en-US/docs/Web/API/File_System_API/Origin_private_file_system), [worker-only synchronous access handles](https://developer.mozilla.org/en-US/docs/Web/API/FileSystemSyncAccessHandle), and [storage quotas/eviction](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)
- [Persistent storage request](https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/persist)
- [AudioWorklet](https://developer.mozilla.org/en-US/docs/Web/API/AudioWorklet)
- [Prioritized Task Scheduling: scheduler.yield()](https://developer.mozilla.org/en-US/docs/Web/API/Scheduler/yield)
- [Navigation API](https://developer.mozilla.org/en-US/docs/Web/API/Navigation_API) and [View Transition API](https://developer.mozilla.org/en-US/docs/Web/API/View_Transition_API)
- [File System Access picker availability](https://developer.mozilla.org/en-US/docs/Web/API/Window/showOpenFilePicker)
- [WebTransport W3C Candidate Recommendation Snapshot, 30 July 2026](https://www.w3.org/TR/webtransport/)
- [WebXR W3C Candidate Recommendation Draft, 29 October 2026](https://www.w3.org/TR/2026/CRD-webxr-20261029/)

The capability matrix is local diagnostics only. It reports whether an API surface is exposed; it does not claim that a device-specific codec, GPU feature, permission or operation is usable. The VANTA DECK compute canary performs a separate bounded WebGPU execution/readback test.
