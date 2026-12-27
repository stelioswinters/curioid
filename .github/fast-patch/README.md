# CURIOID fast-patch build helpers

This directory contains transformations applied to the latest verified Cloudflare Pages root artifact without running the Astro build.

The current performance attribution patch extends the existing Health Check with:
- Long-animation-frame timing plus same-origin script paths, function names and forced-layout duration when the browser exposes attribution.
- Largest Contentful Paint element and asset path.
- Layout-shift source elements and slowest Event Timing targets.
- Duplicate resource paths, initiator types, encoded bytes, repeated transfer bytes and summed request time.
- Image decode and layout stability: intrinsic image dimensions, async decode coverage, lazy-loading counts and completed broken images.
- The build helper adds `decoding="async"` to non-eager static images that do not already declare a decoding policy. It leaves explicitly eager images untouched and avoids rewriting inline script/style content.

The patch deliberately keeps the existing warning thresholds. It adds evidence instead of hiding warnings or changing them into passes. It reads no input values or page text and does not transmit diagnostic data.

The helper refreshes the lazy Health Check module's SHA-384 pin and cache key, dependent HTML SRI values, and the offline shell cache version. It is run by both the full-release workflow and the fast-patch workflow. Future source releases therefore retain the diagnostic improvements. The preflight checks the dependent homepage and app HTML, lazy Health Check module, Control Panel loader and offline service-worker shell. It does not rebuild thumbnails, so thumbnail output can differ from a full-build baseline. A patch is accepted only when the affected integrity pins and dependent files still match.

For the user-facing release process, see ../live-overrides/README.md and CURIOID-PAGES.md.


## Current release boundary (2026-12-27)

The fast-patch workflow is now manual-only and creates a validated artifact for inspection. It does not publish to production. Cloudflare Pages Git integration is the sole automatic publisher for the Git-integrated `curioid` project, and builds commits pushed to `main`. Retained static overrides are applied directly by `.github/scripts/build-curioid-pages.sh`, including integrity and offline-shell cache refresh. Do not attempt Wrangler Direct Upload against this Git-integrated project.
