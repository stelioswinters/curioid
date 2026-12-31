# CURIOID production guide

## Canonical production site

**https://curioid.pages.dev/** is the only canonical public CURIOID address.

- Homepage: `https://curioid.pages.dev/`
- Workbench: `https://curioid.pages.dev/workbench/`
- Apps: `https://curioid.pages.dev/apps/<app-id>/`
- Games: `https://curioid.pages.dev/games/<game-file>`
- Root PWA scope: `/`
- Canonical metadata, sitemap, release marker and immutable edge policy all belong to `curioid.pages.dev`.

New links and installed mobile shortcuts must use the Pages hostname. The old `/curioid/` path is not part of the canonical route tree. The build retains redirects from `/curioid` and `/curioid/*` to the corresponding root-based route for old bookmarks.

The previous `stelioswinters.com/curioid/` address is legacy compatibility only. CURIOID must continue to work if that domain disappears. It is not used as the app origin, canonical URL, release marker source, audit target or service-worker scope.

## Publishing

- Cloudflare Pages project: `curioid`
- Repository: `stelioswinters/curioid`
- Production branch: `main`
- Build command: `bash .github/scripts/build-curioid-pages.sh`
- Published directory: `website/v2/dist`
- Node.js: `26.13.0`
- Source archive: `CURIOID.zip`

A production commit on `main` triggers Cloudflare Pages. The production build creates the root-mounted Astro site, stamps the exact commit/release marker, creates the immutable CSP policy and Pages middleware, verifies the root PWA scope, then runs browser acceptance and the app-entry audit before publication.

A release is complete only when Cloudflare reports a successful production deployment and the public Pages root serves the exact commit/version from the release marker. A successful build without a completed deployment is not a published release.

## Mobile and installed PWAs

The installed CURIOID origin is part of a PWA's identity. A shortcut installed from `stelioswinters.com` cannot be converted into a `curioid.pages.dev` installation by a service-worker update because these are different origins.

After confirming the new Pages deployment:
1. Open `https://curioid.pages.dev/` on the phone.
2. Remove the old CURIOID home-screen shortcut installed from the previous domain.
3. Add CURIOID to the home screen again from the Pages hostname.

The Pages build stamps one release version into the homepage, app routes, manifest, worker and release marker. The service worker uses `updateViaCache: 'none'` and the automatic release updater checks for the current worker so an old installed Pages app can update without a manual cache clear.

## Verification

The production session diagnostics and independent app-entry audit target only `https://curioid.pages.dev/`. They verify:
- Exact release commit and version from the Pages-root marker.
- Canonical metadata, root sitemap and root PWA manifest.
- Service-worker scope `/` and version alignment.
- All app routes and thumbnails from the Pages origin.
- Mobile and desktop browser loads, security headers, CSP and app interactions.

An unavailable or inconclusive route or asset is not considered a pass.
