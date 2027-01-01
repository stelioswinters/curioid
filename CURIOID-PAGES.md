# CURIOID production guide

## Sole production origin

**https://curioid.pages.dev/** is the only public CURIOID website.

- Homepage: `https://curioid.pages.dev/`
- Workbench: `https://curioid.pages.dev/workbench/`
- Apps: `https://curioid.pages.dev/apps/<app-id>/`
- Games: `https://curioid.pages.dev/games/<game-file>`
- Root PWA scope: `/`
- Canonical metadata, sitemap, manifest, release markers, security policy and audit target all use this origin.

All internal site links are hostname-root relative. There is no second production host, custom-domain route, or alternate copy of the site.

## Publishing

- Cloudflare Pages project: `curioid`
- Repository: `stelioswinters/curioid`
- Production branch: `main`
- Build command: `bash .github/scripts/build-curioid-pages.sh`
- Published directory: `website/v2/dist`
- Node.js: `26.13.0`
- Source archive: `CURIOID.zip`

A commit on `main` triggers the Cloudflare Pages production build. Production releases are complete only when Cloudflare reports a successful deployment and both public release markers match the exact commit.

## Mobile and installed PWAs

A browser installation is bound to the origin from which it was installed. To use the sole production site on a phone, open `https://curioid.pages.dev/` and install CURIOID from that page. Remove any older shortcut installed from a different origin; browser-local data does not automatically transfer between origins, so export anything important from an older installation before removing it.

The Pages build stamps one release version into the homepage, app routes, manifest, worker and release marker. The service worker uses `updateViaCache: 'none'` and the automatic release updater checks for the current worker.

## Verification

The production Health Check, all-app audit and multi-tier boundary audit target only `https://curioid.pages.dev/`. They verify:
- Exact release commit/version and immutable security-policy fingerprint.
- Canonical metadata, root sitemap and root PWA manifest.
- Service-worker scope `/` and version alignment.
- All app routes and thumbnails from the Pages origin.
- Mobile and desktop browser loads, security headers, CSP and app interactions.
- Client state/prototype safety, dialog lifecycle, timers/audio cleanup, JSON/CSV boundaries, and print/filter behavior.

A failed, unavailable or inconclusive route or asset is not considered a pass.
