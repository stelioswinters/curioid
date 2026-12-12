# ADR-0001: Static Astro shell with native TypeScript modules

- **Status:** Accepted for the first 2.0 foundation prototype
- **Date:** 11 December 2026
- **Scope:** Homepage, discovery shell and future first-party app host

## Decision

Use Astro 7.4 as the static content shell, with TypeScript and native DOM APIs for small interactive features. Keep the output static and preserve the existing `/curioid/` base path. Use Astro's Vite-based bundling and code splitting for app modules as they are migrated.

Do not add React, Svelte, Vue or another UI framework to the homepage by default. An individual app can justify a framework later, but that choice must remain local to the app and must not add its runtime to the homepage unnecessarily.

## Why

- The homepage is primarily a discovery and presentation surface. It benefits from static HTML and CSS without a mandatory client runtime.
- Only specific controls, such as the featured carousel and catalogue filters, need browser JavaScript.
- Astro's current Islands architecture keeps ordinary components static unless an interactive island is deliberately enabled. The shell can use a small standard script instead of hydrating a full UI framework.
- Static output matches the existing hosting model and avoids introducing a server dependency.
- TypeScript boundaries can be introduced for app contracts, storage schemas and registries without rewriting legacy apps first.

## Constraints

- Node.js 22.23.4 or newer is the development/build runtime. The pinned Astro 7.4.14 package requires this engine floor.
- The first build remains static and deploys under `/curioid/`.
- Large experiences stay independently loaded; no app payload is imported by the homepage registry.
- The old root application remains untouched until preview acceptance and an explicitly authorized release cutover.

## Revisit only if

A small implementation prototype shows Astro materially complicates route compatibility, static hosting, app lifecycle integration or CSS isolation compared with a Vite-only static shell. Do not reopen this decision based on preference alone.

## References

- Astro 7.4 current product/docs overview: https://astro.build/
- Astro Islands Architecture: https://docs.astro.build/en/concepts/islands/
- Astro 7.4 release notes: https://astro.build/blog/astro-74/
