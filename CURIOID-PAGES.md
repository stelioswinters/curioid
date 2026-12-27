# CURIOID Cloudflare Pages alternative

CURIOID has two publishing targets with their own URL roots:

- Primary site: https://stelioswinters.com/curioid/
- Alternative Pages site: https://curioid.pages.dev/

The Pages project is named `curioid` and is connected to `stelioswinters/curioid` on the `main` branch. It uses `.github/scripts/build-curioid-pages.sh` and publishes `website/v2/dist`.

The Pages build starts from the same `CURIOID.zip` source archive as the primary deployment. It runs the shared source preparation and live-polish steps, builds Astro, generates all app thumbnails, and runs browser acceptance, Control Panel and app-entry audits against the final root-based output.

## URL structure

The Pages hostname is the site root. The brand name is not repeated as a path segment.

- Homepage: `/`
- Workbench: `/workbench/`
- App routes: `/apps/<app-id>/`
- Game assets: `/games/<game-file>`
- App thumbnails: `/app-thumbnails/<app-id>.webp`

For example, Stillwater is published at `/apps/stillwater/`, with its game asset at `/games/stillwater.html` and thumbnail at `/app-thumbnails/stillwater.webp`.

The source archive intentionally retains the `/curioid` base for the primary custom domain. The Pages-only build rewrites root-relative internal paths after compiling, recalculates local Subresource Integrity values and inline-script CSP hashes, and exports a matching Pages edge policy. It does not modify the source archive or the primary domain's path configuration.

Old links under `/curioid/*` permanently redirect to the corresponding root-based route. The Pages version retains primary-site canonical URLs, so it remains an alternate delivery URL rather than a second SEO identity.

Do not remove the Pages build helper or point this project back to the retired `curioid.github.io` source repository.

## Live production verification (2026-12-27)

The canonical Cloudflare Pages production deployment is:

- Deployment: `6dee4b1b-6ac8-4aa9-bdae-f1080bf72963`
- Source commit: `e2d9b369a7860f73e98776243bc09a059c3ade66e403400d005f265a9c64f3af`
- URL: https://curioid.pages.dev/
- Build and deploy stages: successful

Independent public-host browser verification confirmed:

- Homepage and app entry routes return HTTP 200 from the hostname root.
- The root homepage has one main landmark and no nested `/curioid/` internal asset links.
- Sandbox OS reaches `SANDBOX READY`; an unsaved render test succeeds inside the isolated iframe with `sandbox="allow-scripts"`.
- No page errors, console errors, failed requests or HTTP error responses occurred during that live Sandbox test.
- Full public Health Check: 120 checks, 109 passed, 11 warnings, 0 failures; 58/58 routes, 58/58 thumbnails, 58/58 HTML/title/safe-route/release checks.

The 11 remaining live Health Check warnings are browser-environment or observability warnings, plus three canonical-path false positives found in the Health Check itself. Those three checks were corrected in the latest source change by composing the primary `/curioid/` canonical prefix from separate string parts so the Pages root rewrite cannot accidentally remove it. The Pages root rewrite also now has a fail-closed regression guard for all three checks. This correction is awaiting the next production build.

## Publishing workflow

The GitHub source remains connected as the code source of record. Cloudflare Pages preview auto-deployments are disabled. Production auto-deployments are enabled only for the current correction build; once that deployment is successful, disable automatic Git-triggered production deployments again.

A Cloudflare Pages Direct Upload API smoke test successfully created and removed a temporary preview deployment. The API sequence is: obtain a project upload token, check which manifest hashes are missing, upload only missing assets, then create a deployment with a manifest and the Pages `_headers` / `_redirects` configuration. For future release batches, prefer this direct-upload path over repeated Git-connected rebuilds. Keep the existing GitHub source connected for source history and recovery.

The Cloudflare Pages project must remain on the hostname-root output. Do not deploy the primary `/curioid/` output artifact directly to `curioid.pages.dev` without the Pages root rewrite and refreshed SRI/CSP values.
