# CURIOID daily hub and lightweight OS expansion

## Product direction

CURIOID should become a place people return to because it offers something to play, explore or create each day, not because it asks for an account or pushes notifications. The experience remains local-first and useful without sign-in.

## Implemented in this pass

- Daily Spark: one deterministic creative prompt per visitor-local date, selected from the existing catalogue and operating-system rooms.
- Explicit launch: the user chooses whether to open the suggested room. No project bundle is mounted just to display the prompt.
- Device-local progress: a small bounded history and simple streak display. Web Locks coordinate writes across tabs when available.
- Offline delivery: the module is SRI-pinned and included in the shell's exact-hash offline asset manifest.
- The home page's existing featured carousel and catalogue stay intact. Daily Spark is additive and uses the existing project launcher.

## Next hub layers

1. **Dedicated personal start page (foundation already exists):** the Control Panel already has local favourites, recent projects, restore-last-session (up to eight experiences), a memory toggle and recovery import/export. Next, make this personal space easier to reach from the homepage and unify pinned apps/rooms without creating a second storage system or remote profile.
2. **Creative streaks without pressure:** optional weekly themes, small challenges and collections; allow skips and never punish a missed day.
3. **Community discovery (opt-in):** curated public creations and remix links only after a safe publishing backend, abuse reporting, copyright workflow and clear privacy rules exist. Do not add a public upload surface to the static site without those controls.
4. **Creator toolkit:** project templates, guided tutorials, save/export handoff and a single library for artifacts from UMBRA, Echonoise, AURA, AETHER, NOURISH, Doors98 and DREAMFORGER.
5. **Seasonal collections:** short-lived theme pages that reuse existing projects rather than bundling more assets into the homepage.
6. **Accessibility-first discovery:** keyboard navigation, labels, reduced-motion handling, text alternatives and responsive layouts for every daily item.

## Performance guardrails

- Homepage-only feature code should stay small, deferred and independently SRI-pinned.
- Never download all operating-system code on homepage load.
- Keep category bundles lazy. A category should load when a visitor enters it or opens a room; it should not run every OS on page startup.
- Prefer shared lightweight services to duplicate implementations inside every OS.
- Use Workers/OffscreenCanvas only for CPU-heavy work with a measured benefit; terminate them on close and visibility loss.
- Respect Save-Data, low-memory and slow connections; cap simultaneous asset fetches.
- Use bounded local storage, versioned schemas, cross-tab locks and export/restore paths for user creations.
- Benchmark 320 px mobile, 200% zoom, low-memory desktop and the current 1056 px viewport before promoting an optimisation.
