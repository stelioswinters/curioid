# ADR-0005: Serve the homepage controller as a static public module

- **Status:** Accepted for the 2.0 foundation
- **Date:** 11 December 2026
- **Scope:** Homepage behaviour shared through the Astro layout

## Decision

Serve `public/homepage.js` as a native browser ES module from the configured `/curioid/` base path. Use an inline external module script in the shared Astro layout. Keep the homepage controller in one runtime source file and include it in the strict TypeScript check through `--allowJs --checkJs`.

## Context

The exact-head Astro checks passed, but static prerender repeatedly failed while resolving the generated virtual-script path for a TypeScript script declared in the shared layout. Changing the layout script from a `src` attribute to a bundled module import reproduced the same prerender failure. The issue is specific to the layout's generated script manifest, not to the controller's DOM behaviour or type-checking.

## Consequences

- The browser loads one small native ES module after the static HTML is parsed.
- The homepage remains server-rendered/static and requires no client framework or server runtime.
- No app code is added to the homepage bundle.
- The public script is type-checked with TypeScript's JavaScript checker, so it remains subject to strict diagnostics.
- The build no longer depends on resolving Astro's virtual script manifest entry for this shared layout.

## Guardrails

- Keep the module dependency-free and limited to homepage controls.
- Do not use it as a place for app implementations or persistent visitor state.
- Keep reduced-motion behaviour, keyboard support, accessible carousel status and category/search functionality intact.
