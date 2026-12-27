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

The GitHub source remains connected as the code source of record. Cloudflare Pages preview and production Git-triggered deployments are disabled. Publishing is handled by the dedicated direct-upload workflows described in the current publishing architecture below.

A Cloudflare Pages Direct Upload API smoke test successfully created and removed a temporary preview deployment. The API sequence is: obtain a project upload token, check which manifest hashes are missing, upload only missing assets, then create a deployment with a manifest and the Pages `_headers` / `_redirects` configuration. For future release batches, prefer this direct-upload path over repeated Git-connected rebuilds. Keep the existing GitHub source connected for source history and recovery.

The Cloudflare Pages project must remain on the hostname-root output. Do not deploy the primary `/curioid/` output artifact directly to `curioid.pages.dev` without the Pages root rewrite and refreshed SRI/CSP values.

## Final correction deployment (2026-12-27)

The follow-up diagnostic-path correction is now deployed and canonical on Cloudflare Pages:

- Deployment: `79904093-cb94-4caf-9902-9dbe7c1e32d6`
- URL: https://79904093.curioid.pages.dev
- Source commit: `7bca9dfefc396d81e9db69b1e939f4c554f8c96d345cd4d2a9268946d4376e31`
- Build and deploy stages: successful; this is the current canonical production deployment.
- GitHub Actions source build: completed with successful production build and CodeQL.

The public Health Check was rerun on `https://curioid.pages.dev/` after this deployment:

- 120 checks total; 112 passed, 8 warnings, 0 failures.
- 58/58 public app routes passed.
- 58/58 thumbnail HTTP, MIME type and WebP signature checks passed.
- 58/58 HTML, title, safe route and release metadata checks passed.
- Health Check completed in 2.9 seconds; no uncaught page errors, console errors or HTTP-error responses were recorded.
- The three false positives for canonical URL alignment, SEO canonical metadata and sitemap scope are gone.

The remaining 8 warnings are:

- Response-header observability: `frame-ancestors`, `Permissions-Policy` and HSTS are not exposed to this browser check.
- Browser environment: WebGL/WebGPU capability probes are unavailable in the headless browser, and WebAssembly compilation is intentionally restricted by the site's CSP.
- Performance observations: two long animation frames and one duplicate resource URL were observed in this session. Measured LCP was 908 ms, CLS 0.000 and interaction p75 80 ms. These are warnings, not failed checks.

## Automatic deployment controls and future releases

To prevent every source change from initiating a full deployment:

- Cloudflare Pages Git-triggered production deployments are disabled.
- Cloudflare Pages Git-triggered preview deployments are disabled.
- The GitHub source connection remains intact for source history and recovery.
- `.github/workflows/deploy.yml` is now manual-dispatch only; it no longer runs a second GitHub Pages build/publish for every push. CodeQL remains separately triggered by source changes.

The Cloudflare Pages Direct Upload API has been smoke-tested successfully: project upload token acquisition, asset upload, direct preview deployment creation and deletion were verified. The BLAKE3 content-hash manifest for the current Pages output was also checked against the Pages asset store; unchanged assets can be reused, so a small direct release need not transfer the full site. A complete production release through the Direct Upload API has not yet been executed; use it for the next deliberate batch after verifying its final manifest and changed asset set. Do not claim a full direct release until one succeeds.

## Primary-domain edge security verification

The GitHub deployment job's direct public-response smoke test against `https://stelioswinters.com/curioid/` returned HTTP 200 and independently confirmed the following response headers:

- `X-CURIOID-Edge-Policy: v1`
- `Strict-Transport-Security: max-age=31536000`
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: SAMEORIGIN`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy`
- `Content-Security-Policy`, including `object-src 'none'`, `base-uri 'self'`, and `frame-ancestors 'self'`

Cloudflare API inspection independently confirms the `curioid-edge-security` Worker is deployed (version 1) and attached to both primary-domain routes `stelioswinters.com/curioid` and `stelioswinters.com/curioid/*`. The Worker loads the generated `/curioid/edge-security-policy.json` and fails closed if the policy or mandatory security directives are absent.

The 3 header-visibility warnings in the Pages-hosted Health Check are expected for the alternate `curioid.pages.dev` hostname: it is not covered by the primary-domain Worker routes. They do not mean the primary `stelioswinters.com/curioid/` response is missing those headers; the primary-host public smoke test above confirmed them. Keep these warnings visible when diagnosing the Pages alias rather than reporting them as passes or hiding them.


## Current publishing architecture (2026-12-27)

The live Cloudflare Pages project was rechecked through the Cloudflare API. Its current canonical production deployment is still 79904093-cb94-4caf-9902-9dbe7c1e32d6, built from commit 7bca9dfefc396d81e9db69b1e939f4c554f8c96d345cd4d2a9268946d4376e31. Git-triggered Pages production and preview builds remain disabled.

Two GitHub Actions release lanes are now in the repository:

- CURIOID Pages Direct Release: .github/workflows/pages-direct-release.yml. It runs only when CURIOID.zip, build scripts, or the release workflow change, or when manually dispatched. It invokes the existing complete root-output build and browser QA, stores the verified website/v2/dist folder as the curioid-pages-root artifact, and publishes that artifact with Wrangler Direct Upload when credentials are available.
- CURIOID Pages Fast Patch: .github/workflows/pages-fast-patch.yml. A push under .github/live-overrides/ downloads the latest verified root-output artifact, applies only the changed static files, refreshes affected SRI values and the lazy Health Check pin/cache key, bumps the offline shell cache, verifies diagnostic integrity, and uses Wrangler to publish. It does not run Astro or rebuild the website.

The Pages output artifact is deliberately produced by .github/scripts/build-curioid-pages.sh. The older github-pages artifact from the separate GitHub Pages fallback workflow is not suitable for Cloudflare Pages Direct Upload because it still contains the primary site's /curioid/ base paths. Do not deploy that artifact to curioid.pages.dev.

The fast patch utility only permits replacements of existing static files in the hostname-root output. It does not accept HTML, _headers, _redirects, service-worker source, or new routes. A Health Check replacement automatically receives a fresh SHA-384 loader pin, cache key, dependent HTML SRI, and service-worker shell cache version. Retained overrides are reapplied by future full releases until migrated into CURIOID.zip.

Cloudflare Wrangler uses the Pages direct-upload content-hash workflow, so it can reuse unchanged assets instead of retransferring the full site. A full production Direct Upload has not yet been confirmed. Earlier API smoke testing confirmed the upload token, asset upload, and temporary preview deployment lifecycle, but did not prove a full production release.

One required credential remains: the GitHub repository Actions secret CLOUDFLARE_API_TOKEN. It must contain a Cloudflare Account API token with Account / Cloudflare Pages / Edit permission. The account ID is already configured in both workflows. The full-release workflow can build and archive the verified hostname-root artifact without this secret, but will not publish it. The fast-patch workflow stops with an explicit error rather than claiming the change is live. Add the secret, then run CURIOID Pages Direct Release once to establish the root artifact and perform the first full direct production release. The fast patch lane is then ready for subsequent small changes.
