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

The latest canonical Cloudflare Pages production deployment is:

- Deployment: `79904093-cb94-4caf-9902-9dbe7c1e32d6`
- Source commit: `7bca9dfefc396d81e9db69b1e939f4c554f8c96d345cd4d2a9268946d4376e31`
- Public site: https://curioid.pages.dev/
- Build and deploy stages: successful.

Independent public-host verification confirmed the hostname-root structure, old `/curioid/*` bookmark redirects, and Sandbox OS reaching `SANDBOX READY`. An unsaved Sandbox render succeeded inside an opaque iframe with `sandbox="allow-scripts"`; no page errors, console errors, failed requests, or HTTP error responses occurred during that live Sandbox test.

The latest public Health Check on the Pages hostname recorded:

- 120 checks total; 112 passed, 8 warnings, 0 failures.
- 58/58 public app routes passed.
- 58/58 thumbnail HTTP, MIME type and WebP signature checks passed.
- 58/58 HTML, title, safe-route and release metadata checks passed.
- Health Check completed in about 2.9 seconds with no uncaught page errors, console errors or HTTP-error responses.
- The previous canonical-path, SEO canonical and sitemap-scope false positives are fixed.

The remaining 8 warnings are real observations and must not be hidden or relabelled as passes:

- Three response-header visibility checks for HSTS, Permissions-Policy and `frame-ancestors` are specific to the Pages alias. The custom-domain security Worker is attached to `stelioswinters.com/curioid` and `stelioswinters.com/curioid/*`, not `curioid.pages.dev`. A separate public response check confirmed the expected security headers on the primary custom domain.
- WebGL/WebGPU are unavailable in the headless diagnostic browser.
- WebAssembly compilation is intentionally restricted by the site's strict CSP; application fallbacks remain.
- Two long animation frames and one duplicate resource URL were seen in the earlier performance sample. That sample measured LCP at about 908 ms, CLS 0.000 and interaction p75 at 80 ms. These are performance warnings, not broken-route failures. The new diagnostic attribution work is described below; it has not yet been published to the public site.

## Publishing workflow

The GitHub source remains connected as the code source of record. Cloudflare Pages preview and production Git-triggered deployments are disabled. Publishing is handled by the dedicated direct-upload workflows described in the current publishing architecture below. Full Astro builds trigger only for CURIOID.zip or the explicitly enumerated output-generating scripts and homepage assets. Static patches, diagnostic-helper changes, integrity-check updates and live-verification changes use the fast artifact lane and do not rebuild Astro.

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

- CURIOID Pages Direct Release: .github/workflows/pages-direct-release.yml. It runs when CURIOID.zip or a .github/scripts/** file changes, or when manually dispatched. It invokes the existing complete root-output build and browser QA, stores the verified website/v2/dist folder as the curioid-pages-root artifact, and publishes that artifact with Wrangler Direct Upload when credentials are available.
- CURIOID Pages Fast Patch: .github/workflows/pages-fast-patch.yml. Static overrides, performance-diagnostic updates and fast-lane verification-tool changes download the latest verified root-output artifact, apply only the changed files/transformations, refresh affected SRI values and the lazy Health Check pin/cache key, bump the offline shell cache, verify diagnostic integrity, then use Wrangler Direct Upload to publish. It does not run Astro. Commits containing site-source or output-generating build inputs are handed to the full release and skipped by the fast lane, preventing stale-artifact races.

The Pages output artifact is deliberately produced by .github/scripts/build-curioid-pages.sh. The older github-pages artifact from the separate GitHub Pages fallback workflow is not suitable for Cloudflare Pages Direct Upload because it still contains the primary site's /curioid/ base paths. Do not deploy that artifact to curioid.pages.dev.

The fast patch utility only permits replacements of existing static files in the hostname-root output. It does not accept HTML, _headers, _redirects, service-worker source, or new routes. A Health Check replacement automatically receives a fresh SHA-384 loader pin, cache key, dependent HTML SRI, and service-worker shell cache version. Retained overrides are reapplied by future full releases until migrated into CURIOID.zip.

The fast-patch workflow has been exercised end to end against the verified root artifact. Run 52059394218 (run number 7) first validated the static override lane using a harmless temporary robots.txt test override, which has since been deleted. Run 52059972698 (run number 11) then validated the performance patch without that temporary override. It reused the root artifact, transformed the Health Check module, added async image decoding hints to 90 non-eager images across the output, verified the dependent integrity declarations and saved artifact 17955908273. A static audit of all 81 HTML pages found 100 image elements; all 100 now request async decoding and all 100 have intrinsic width and height. The homepage contains 89 images, 88 lazy-loaded. All 54 local SRI references matched their asset bytes, with zero mismatches or missing assets. Only five output files changed compared with the baseline, demonstrating that the fast lane can prepare a small content-addressed update rather than rebuilding the site. Both patched artifacts are preflight results, not production deployments.

Cloudflare Wrangler uses the Pages direct-upload content-hash workflow, so it can reuse unchanged assets instead of retransferring the full site. A full production Direct Upload has not yet been confirmed. Earlier API smoke testing confirmed the upload token, asset upload, and temporary preview deployment lifecycle, but did not prove a full production release.

One required credential remains: the GitHub repository Actions secret CLOUDFLARE_API_TOKEN. It must contain a Cloudflare Account API token with Account / Cloudflare Pages / Edit permission. The account ID is already configured in both workflows. The full-release workflow can build and archive the verified hostname-root artifact without this secret, but will not publish it. The fast-patch workflow still applies its overrides, runs integrity checks and saves the patched artifact, then clearly skips the publish step. It never claims a change is live until Wrangler deploy and public verification succeed. The first verified root artifact already exists; add the secret, then run CURIOID Pages Direct Release once to perform the first full direct production release. The fast patch lane is then ready for subsequent small changes.


## Direct release and performance diagnostic preflight (2026-12-27)

The first root-output build workflow completed successfully:

- GitHub Actions run: 52058692562.
- Build job: full Pages root build and browser acceptance passed.
- Control Panel browser acceptance passed, including Basic/Expert gating, 11 sections, Overview-first, Quick Find, lazy diagnostics, report download, Basic reset and 390px mobile layout.
- Live app-entry audit: 58/58 passed; 0 failed; 0 console errors; 0 failed requests.
- The correct Pages hostname-root artifact was saved as `curioid-pages-root`, artifact ID 17955787412, 351 files, 16,081,051 bytes, retained until 2027-01-26.
- The production direct-upload step was skipped because the GitHub Actions secret `CLOUDFLARE_API_TOKEN` is not configured. Therefore the public deployment remains 79904093 and no new production release is claimed.

The dedicated fast-patch workflow was then exercised using that verified artifact:

- GitHub Actions run: 52059394218, run number 7, succeeded.
- It reused the root artifact, without running Astro.
- The static override applicator and performance attribution patch completed successfully.
- The patched artifact was saved as `curioid-pages-fast-patch`, artifact ID 17955592706, 351 files, 16,085,352 bytes.
- The patched Health Check module passed Node syntax validation. Its live lazy-loader SHA-384 matched the exact module bytes, its cache query matched the module's SHA-256 prefix, and the HTML SRI and offline shell cache were refreshed. The resulting service-worker cache in this test artifact is `curioid-v2-runtime-shell-r6`.
- The performance report now attributes long animation frames to script URL/function and forced-layout time when the browser provides those details. It also names the LCP element/asset, layout-shift elements, slow interaction event targets, and duplicate resource URLs with initiator types and repeated-transfer sizes. Existing warning thresholds are preserved.
- These improvements are part of the current GitHub source and fast/full release workflows, but the patched artifact was not published. Do not describe the new diagnostics as live until a later direct-upload run succeeds.

The only outstanding release prerequisite is the repository Actions secret `CLOUDFLARE_API_TOKEN`. Add a Cloudflare Account API token with Account / Cloudflare Pages / Edit permission under GitHub repository Settings, Secrets and variables, Actions. Both workflows already contain the account ID. Once the secret exists, run `CURIOID Pages Direct Release` once for the first complete Direct Upload production release. Subsequent small static changes are placed under `.github/live-overrides/<path-relative-to-Pages-root>`; a push to main runs `CURIOID Pages Fast Patch`, reuses the latest verified root artifact, and uploads via Wrangler without rebuilding Astro.


### Image decoding preflight details

The verified root output contains 89 homepage image elements across 58 unique thumbnail URLs. The 88 catalogue thumbnails are already lazy-loaded and all 89 homepage images declare intrinsic width and height. The latest fast-patch preflight adds asynchronous decode hints to the non-eager images (90 image tags across the complete output), without changing their dimensions, source URLs, loading policy, or visual layout. The Health Check adds an Image decode and layout stability row to report async decoding coverage, images missing intrinsic dimensions, and completed broken image loads. This targets possible main-thread decode pressure while preserving the original long-frame thresholds. It is a safe performance improvement, but no live performance reduction is claimed until it has been published and measured in a real browser session.


## Latest no-rebuild Chromium preflight (2026-12-27)

Fast-patch run #31 completed successfully: GitHub Actions run 52063252482, artifact 17956493927 (`curioid-pages-fast-patch`, 16,090,662 bytes). It reused the verified hostname-root artifact, applied the diagnostics optimizations, refreshed SRI and the offline cache, ran the expanded integrity gate, and completed Chromium Control Panel/Health Check acceptance. It did not run Astro.

The browser acceptance produced 121 checks, 112 passed, 9 warnings and 0 failures. It also verified 58/58 app routes and 58/58 thumbnails. The 9 warnings were:
- Local-preview header visibility and missing local service-worker registration (the static preview server does not execute Cloudflare Pages `_headers` or reproduce the production custom-domain Worker route).
- No WebGPU adapter in the headless Chromium runner.
- WebAssembly compilation blocked by the site's intentional CSP.
- One current-session performance warning for long animation frames. The sample recorded 7 frames above 50 ms total duration, but 0 exceeded 50 ms of main-thread blocking; attributed forced layout was 1 ms.

Performance evidence from this specific browser session:
- LCP: 184 ms; observed LCP element was the homepage screenshot image.
- CLS: 0.000 across the sample.
- Event Timing p75: 112 ms across 12 events; slowest observed events were 152 ms.
- 7 long animation frames, 0 with at least 50 ms main-thread blocking, 1 ms aggregate forced layout.
- 19 initial resource entries, about 1,012 KB measurable transfer, 0 resources above the 1.5 s slow-resource threshold and 0 duplicate resource URLs.
- Image decode and layout check passed: 95 images, 94 explicitly lazy-loaded, 95/95 non-eager images requesting async decoding, 0 missing intrinsic dimensions and 0 completed broken image loads.

The result batching change was motivated by the preceding Chromium run, which showed a 49 ms forced-layout contribution from the Health Check. After batching result rows into a DocumentFragment and yielding every 12 completed checks, the next comparable run showed 1 ms attributed forced layout and interaction p75 improved from 152 ms to 56 ms. Subsequent samples varied in total long-frame count (3 to 7), but did not show a frame with 50 ms or more of main-thread blocking. Treat these numbers as controlled headless-browser samples, not real-user field measurements.

Current performance diagnostic capabilities:
- Report the LCP element and URL, layout-shift source elements, slow interaction targets, long-frame scripts/functions, forced-layout duration, and duplicate resource URLs/initiators/transfer sizes.
- Separately classify frames with at least 50 ms of main-thread blocking from frames whose total duration is high but blocking time stays below 50 ms.
- Check lazy loading, asynchronous decoding, intrinsic image dimensions and broken completed image loads.
- Keep existing warning thresholds and preserve the warning evidence rather than relabelling it as a pass.

The new batching, image decoding and frame classification helpers are version-marked and are required by the compiled-output integrity gate. The fast lane now includes real Chromium acceptance after patching. This preflight artifact is still not a production deployment because `CLOUDFLARE_API_TOKEN` is missing from GitHub Actions; the live Pages deployment remains 79904093. Add that single repository secret to enable the direct upload and the post-deploy public smoke test. Do not treat artifact 17956493927 as live.


## Latest fast-lane browser validation (2026-12-27 05:33 UTC)

GitHub Actions run 52063252482 (run 31) completed successfully on source commit `c8aeb53d297a15a87b69d4f2019d7f43acfebd985274ba1103fa61af85609d94`.

The fast workflow reused the latest verified hostname-root artifact. It did not run Astro or perform a full website build. It installed dependencies from the locked source archive, applied the diagnostics/integrity patch, installed Chromium, ran the live Control Panel and Health Check browser acceptance, and saved patched artifact 17956493927 (16,090,662 bytes). Health Check SRI and lazy-loader integrity matched the generated bytes. The browser test also confirmed that a blocked Health Check module request leaves a visible error and downloadable fallback report.

Latest Chromium preview results:

- 121 checks: 112 passed, 9 warnings, 0 failures; 143 detailed rows in 22 visible groups.
- 58/58 app routes and 58/58 thumbnails passed.
- LCP 184 ms, CLS 0.000, interaction p75 112 ms across 12 events.
- 19 initial resource entries, about 1,012 KB measurable transfer, 0 resources over 1.5 seconds and 0 duplicate URLs.
- 95 images; 95/95 non-eager images request async decoding; 0 missing intrinsic dimensions and 0 completed broken image loads.
- 7 animation frames exceeded 50 ms total duration, but 0 had 50 ms or more of main-thread blocking. The largest observed frame was 96 ms total with 33 ms blocking. Script attribution identified the Health Check evaluation at 11 ms with 1 ms forced layout on a separate frame. This points to rendering/paint work rather than a single 50 ms JavaScript task; it remains a warning for further real-browser investigation.

The 9 warnings in this local static-preview run are observability/environment items: three response headers are not exposed by the static preview server, three service-worker checks cannot see a registration in that server, WebGPU has no usable adapter, WebAssembly compilation is intentionally restricted by CSP, and the frame-duration observation described above. These preview-only service-worker/header warnings must not be presented as a fresh live-production scan.

**This run did not publish to Cloudflare.** Its Direct Upload step was skipped because `CLOUDFLARE_API_TOKEN` is not present in the repository's Actions secrets. The public Pages production deployment remains `79904093-cb94-4caf-9902-9dbe7c1e32d6` from commit `7bca9dfefc396d81e9db69b1e939f4c554f8c96d345cd4d2a9268946d4376e31`. Cloudflare Git-triggered preview and production deployments remain disabled. Do not re-enable them to work around the secret: they would reintroduce full Git builds and the repository's SHA-256 Git object format is not supported by Pages Git cloning.

### One-time credential handoff

The connected Cloudflare account is accessible for Pages project management and its API confirms the Pages Write permission group. The connected GitHub integration can update repository contents and workflows but does not expose GitHub's Actions secrets API. The release secret therefore cannot be installed from this connection. The owner must add one repository Actions secret:

- Name: `CLOUDFLARE_API_TOKEN`
- Value: a Cloudflare Account API token scoped to this account with **Pages Write** only.
- GitHub location: repository **Settings → Secrets and variables → Actions → New repository secret**.

Once saved, run **CURIOID Pages Direct Release** once. That creates the first full Direct Upload production release. The fast lane can then publish subsequent `.github/live-overrides/<path>` patches and diagnostic updates from the cached root artifact without rebuilding Astro. The secret must not be committed to the repository, placed in a workflow YAML file, or pasted into chat.


The fast-patch workflow also caches Playwright browser binaries and keys npm dependency caching to `website/v2/package-lock.json`. This avoids downloading the browser and dependency package cache again for each small patch. Workflow lint run 6 (52063659627) passed after this change. The temporary `.github/live-overrides/robots.txt` canary was removed; only the README remains in the override directory.


## Direct Upload content-store preflight (2026-12-27)

The production project's Pages upload-token endpoint and the asset `check-missing` endpoint were tested using the connected Cloudflare account. The Cloudflare API accepted a BLAKE3 manifest inventory for the latest verified fast-patch artifact (run 52063252482, artifact 17956493927).

- 349 URL paths in the Pages asset manifest (the two Pages configuration files, `_headers` and `_redirects`, are separate multipart fields).
- 338 unique BLAKE3 content hashes after deduplication.
- 275 hashes already exist in Cloudflare's Pages asset store and can be reused.
- 63 hashes are missing and require upload: 58 WebP thumbnails plus five updated output files (`index.html`, `apps/throat-lab/index.html`, the Health Check module, the Control Panel loader and the service worker).
- The missing files total 3,292,398 bytes before base64 encoding. The remaining asset data does not need to be transferred again.

This was a read-only asset-store check. No files were uploaded and no deployment was created. It confirms the fast content-addressed release can avoid retransferring the whole site. Cloudflare's Direct Upload API requires the short-lived upload JWT for asset checks/uploads and an authenticated API request for deployment creation; the official Pages API also requires leading-slash manifest paths and separate file parts for `_headers` and `_redirects`. See the [Cloudflare Pages API documentation](https://developers.cloudflare.com/pages/configuration/api/).

The only publish blocker remains the missing repository Actions secret `CLOUDFLARE_API_TOKEN`. Cloudflare account access and Pages Write permission are available, but the connected GitHub integration exposes no Actions Secrets write operation. The token must be added once through GitHub repository Settings → Secrets and variables → Actions. Do not put it in source, a normal repository variable, or this chat.


## Publishing configuration correction (2026-12-27)

This section supersedes earlier statements in this file that say Cloudflare Pages production deployments are disabled or that the GitHub Actions `CLOUDFLARE_API_TOKEN` secret is required for the normal production path.

The Cloudflare Pages project was updated through the authenticated Cloudflare API and then independently re-read to verify:

- GitHub source: `stelioswinters/curioid`.
- Production branch: `main`.
- Automatic production deployments: enabled.
- Preview deployments: remain disabled.
- Existing build command and output directory are preserved: `bash .github/scripts/build-curioid-pages.sh` and `website/v2/dist`.
- Hostname-root routing remains the expected production layout: `/`, `/workbench/`, `/apps/*`, and `/games/*`.

The previous GitHub Actions workflows were not reliable production publishers: they could finish successfully after skipping the Wrangler upload because `CLOUDFLARE_API_TOKEN` was absent. The publishing architecture has been corrected:

- `CURIOID Pages Build and QA` is manual-only and produces a verified hostname-root build artifact. It is not labelled or treated as a live deployment.
- `CURIOID Fast Patch Artifact Preflight` is manual-only and validates a patch against the latest verified root artifact. Its output is not a live deployment.
- Cloudflare Pages Git integration is the sole automatic production publisher for commits on `main`. No repository Actions secret is required for that integrated path.
- Wrangler Direct Upload is not used against the Git-integrated Pages project.
- Retained static overrides are now applied inside `.github/scripts/build-curioid-pages.sh` after the Pages hostname-root rewrite and before final asset, Health Check, and browser validation. A retained Health Check override refreshes dependent integrity pins and the offline shell cache.

The current GitHub source already passed its latest full build and Chromium checks on commit `921d598a1db172091c7f31a2cf7f59fe9f1ef9c738e818f2beebeaab21750a96`. That Actions artifact build is validation evidence only; it is not evidence that the current commit is live. A new Cloudflare Pages production deployment must be confirmed separately from the Pages deployment record after the publishing correction is pushed.


## Confirmed production release (2026-12-27 09:05 UTC)

The publishing correction is now deployed successfully. This section supersedes the earlier pre-release note above that said a new production deployment was still required.

- GitHub production source: `main`, commit `5141f353699d449997a491a4b1b745734244972aedeaec6204d3682cf1220041`, message: `Apply retained overrides after final output transformations`.
- Cloudflare Pages deployment: `235b832b-67b0-4e75-babe-162730d713ff`.
- Deployment stages: queued, initialize, clone, build, and deploy all completed successfully.
- Cloudflare's project record now reports that exact deployment and commit as both the latest and canonical production deployment.
- Stable Pages domain remains `https://curioid.pages.dev/`; deployment URL: `https://235b832b.curioid.pages.dev/`.
- Cloudflare project source and output configuration were preserved: repository `stelioswinters/curioid`, production branch `main`, build command `bash .github/scripts/build-curioid-pages.sh`, output `website/v2/dist`, Node `22.23.5`.
- Automatic production deployments are enabled. Preview deployments remain disabled. The Pages project has the `curioid.pages.dev` domain.

The successful Cloudflare build log confirms:

- Site Control Panel browser acceptance passed, including Basic/Expert gating, all 11 sections, Overview-first, Quick Find, lazy diagnostics, report download, Basic reset, and the 390px mobile layout.
- App-entry audit passed 58/58 routes, with 0 failed routes, 0 console errors, and 0 failed requests.
- The built site uses hostname-root routes: `/apps/*` and `/games/*`; previous `/curioid/*` paths redirect to the root routes.
- Cloudflare parsed 2 redirect rules and 7 response-header rules, uploaded the changed assets, and reported `Success: Your site was deployed!`.

The earlier first deployment attempt from commit `6ef183f2867cf8cf94c9a8334b665caba59b66a3d8b7daf0f97412ba10c0fb25` failed at the final Health Check integrity gate because the performance-diagnostics transforms had not yet run. The next commit moved retained overrides and the final integrity gate after the diagnostics and interaction transforms. The corrected commit `5141f35...` then completed the production build and deployment successfully. Keep this failure and its fix recorded rather than counting the first attempt as a successful release.

GitHub Actions checks on the final source commit also passed:

- Workflow lint run `52084684606`: success.
- CodeQL security analysis run `52084684621`: success.

The earlier full Chromium acceptance and 58-app audit were run against the built local Pages preview before deployment. They verify the build output and app behavior, not a separately opened external production browser session. Cloudflare's canonical deployment record confirms production publication; a future hands-on browser session can still be used to catch any CDN, real-device, or user-session-only behavior.

## Current release workflow

- Pushes to `main` trigger Cloudflare Pages Git integration when a non-Markdown build input changes. The configured include rule remains `*`; the `*.md` exclude rule skips Markdown-only updates, including root and nested documentation. Changes to `CURIOID.zip` or `.github` build scripts still trigger production builds.
- `CURIOID Pages Build and QA` is manual-only artifact verification. It does not publish.
- `CURIOID Fast Patch Artifact Preflight` is manual-only patch validation. It does not publish.
- Do not require or add the unused GitHub Actions secret `CLOUDFLARE_API_TOKEN` for the normal Git-integrated Pages release path.
- Do not use Wrangler Direct Upload against this Git-integrated Pages project.


## Homepage diagnostics and QOL pass (2026-12-27)

Source changes are committed through `2fb3fb83542062f6925b0604cf29e9ba215e81de8034144773f18440219d5844`. This is a source-state record, not proof that the changes are live. The build/deployment status is listed below.

### Diagnostic baseline supplied for this pass

The uploaded homepage Health Check report recorded **111/121 passed, 10 warnings, 0 issues** in a 39.8-second run. Its material findings were:

- 58/58 catalogue routes and 58/58 thumbnails passed; no app-route failures, console errors, or failed requests.
- 17 homepage card links were below 24×24 CSS pixels.
- The `#stories-title` heading was a likely text-clipping candidate.
- Homepage response-header inspection did not expose frame embedding restrictions, Permissions-Policy, or HSTS. The probe used HEAD and could produce inconclusive findings.
- The Expert Control Panel loader and Health Check module were being loaded before they were needed, contributing to the first-visit request budget.
- The report also recorded slow first-session resources and high LCP/interaction timings. Those are single-session observations, not field Web Vitals.
- WebGPU adapter discovery, the CSP-blocked WebAssembly canary, and persistent-storage permission are capability/permission observations, not defects to suppress or bypass.

### Implemented source changes

- The Expert Control Panel is now loaded only after Expert mode is selected, or when the Expert entry is focused, hovered, or activated. The actual module still receives exact SHA-384 SRI verification and reports a clear load failure. Basic-mode visits do not fetch the full Control Panel bundle.
- The full Control Panel and Health Check module were removed from the first-visit offline-shell asset list. The normal navigation remains network-first with offline fallback.
- Versioned static scripts, styles, workers, and fonts now use a cache-first path on repeat visits. Static query keys are accepted only for recognized version parameters. The runtime-shell cache name is derived from the content of shipped static code/styles/fonts, and only obsolete CURIOID runtime-shell caches are removed on activation. User/application Cache Storage data is not deleted.
- A narrowly scoped cleanup unregisters only the obsolete `/curioid/` service-worker registration on the `curioid.pages.dev` root homepage. It does not delete caches or app data.
- Homepage catalogue links receive a 32px minimum height, and the Stories title is allowed to wrap inside its grid/flex column.
- The Health Check homepage response-header probe now uses a same-origin GET with a one-byte Range request and retries, instead of relying on HEAD. It inspects the actual response headers without retaining the document body.
- Browser acceptance now explicitly verifies that the Panel module is absent in Basic mode, loads after switching to Expert, and has an SRI digest matching the returned module bytes. It also checks the Stories heading and homepage card link sizes.

### Release-chain debugging during this pass

The lazy Control Panel required updates to several downstream SRI assumptions. These were found by actual Cloudflare build attempts, not hidden or counted as successes:

- Commit `0dcf252...` failed because the Health Check enhancer still required an eager HTML `integrity` attribute.
- Commit `5f3dbb1...` corrected that Health Check assertion, but the performance-diagnostics enhancer still expected the old eager tag.
- Commit `7b0de22...` updated the performance enhancer to refresh the lazy metadata SRI. Its build passed the source compilation, hostname-root rewrite, performance patch, and live QOL transform, but the final verifier then failed with an escaped-quote syntax error.
- Commit `2fb3fb8...` corrected the final verifier's JavaScript syntax and is the current Pages production build candidate.

None of those failed builds reached the deploy stage or replaced production.

### Current deployment truth

- Candidate commit: `2fb3fb83542062f6925b0604cf29e9ba215e81de8034144773f18440219d5844`.
- Candidate Pages deployment: `0687df9e-067a-4ee1-b56a-0937f259e82f`.
- The last Cloudflare API read reported its build stage as **active**; it had not reached deploy.
- The current canonical production deployment is still `8c1923a6-583b-4104-a544-5ae9cb9f285e`, from commit `4a516d1ea2551d0f2971d9232600ed38c6593689c984c6a62fe1b2d92aadd6c6`.
- Therefore the QOL changes above must not be described as live until deployment `0687df9e...` reaches successful build and deploy stages and becomes the project's canonical deployment.
- GitHub CodeQL for candidate commit `2fb3fb8...` was still running at the last check.

### Next release checks

1. Re-read Pages deployment `0687df9e-067a-4ee1-b56a-0937f259e82f` and its build log. If it fails, fix the exact logged issue without discarding the earlier QOL work.
2. On build success, verify the lazy Basic/Expert Panel browser acceptance, live Health Check header read, homepage target sizes, Stories title, and the full 58/58 app-entry audit.
3. Confirm the same deployment ID and commit are both latest and canonical in Cloudflare before describing these changes as live.
4. Check CodeQL for `2fb3fb8...` and retain any real warnings as warnings rather than suppressing them.


## Confirmed homepage diagnostics and QOL production release (2026-12-27 11:32 UTC)

This section supersedes the earlier candidate/pending status in the previous QOL handover. The release completed successfully and was independently confirmed as the canonical production deployment in the Cloudflare Pages project record.

- Production repository branch: `main`.
- Deployed source commit: `7ea917d0f53e36bb033edb5b4d856bfd64ed2eae98bf0a4064675954c802512b` (`Assert the Control Panel leaves Settings closed`).
- Cloudflare Pages deployment: `320e8a96-3b91-4a53-aa2b-3d013adc4c09`.
- Final deployment status: queued, initialize, clone, build, and deploy all successful.
- Cloudflare's project record reports this same deployment ID and source commit as both the latest and canonical production deployment.
- Stable production domain: `https://curioid.pages.dev/`.
- Deployment URL: `https://320e8a96.curioid.pages.dev/`.
- Pages build command/output remain `bash .github/scripts/build-curioid-pages.sh` and `website/v2/dist`; production branch remains `main`, previews remain disabled.

### Delivered QOL and debugging changes

- The Expert-only Site Control Panel is lazy-loaded. Basic-mode visitors do not download the full Panel module on first load. The module is fetched after Expert mode is selected, or when the Panel entry is focused, hovered, or activated. Exact SHA-384 SRI and anonymous CORS are retained, with a visible load-failure message.
- The Health Check remains lazy and SRI-pinned. Its failure path retains a local downloadable fallback report.
- Fixed the actual Settings/Control Panel dismissal defect. The original Panel close listener reopened Settings in Expert mode. The build overlay now replaces that exact listener so dismissal leaves Settings closed and returns focus to the Settings summary. The build also asserts the old reopen handler is absent, preventing a future overlay refresh from silently restoring it.
- Improved the global close handling and browser acceptance so Settings and the Panel are both confirmed closed after dismissal.
- The 17 homepage card links identified in the supplied report now have a 32px minimum height. The Stories heading is allowed to wrap inside its layout track instead of clipping.
- Updated the Health Check homepage response-header probe from HEAD to a same-origin GET with a one-byte Range request and retries. Production header requirements remain enforced: HSTS, X-Frame-Options, Referrer-Policy, Permissions-Policy, and the required CSP directives are not weakened to silence preview-only warnings.
- Optimized repeat visits: versioned static scripts, styles, workers, and fonts can use cache-first responses with a cache name derived from shipped static asset contents. HTML page navigation remains network-first with offline fallback.
- Removed the Expert Control Panel and Health Check bundles from the initial offline-shell pre-cache. The shared dismissal controller remains available in the offline shell.
- Added a narrowly scoped cleanup for the old `/curioid/` service-worker registration on the `curioid.pages.dev` root homepage. It unregisters only that exact obsolete scope and does not delete Cache Storage or application data.
- Enhanced image decoding diagnostics and applied asynchronous decoding hints to 90 non-eager images.

### Final release verification

All required Cloudflare build stages and gates passed:

- Dependency installation and npm security audit.
- Astro production build, type/accessibility checks, release checks, route-root rewrite, and edge-policy export.
- Final Health Check, Control Panel and site-wide interaction integrity.
- Final Pages asset/SRI integrity: 81 HTML pages, 100 images (100/100 non-eager async), 134 local SRI references, 0 missing local assets/mismatches, and 0 malformed HTML closing tags.
- Browser acceptance: homepage, Basic/Expert, keyboard focus, 320px layout, offline interactions, Workbench search, Escape recovery, and 10 core app routes.
- Control Panel browser acceptance: Basic/Expert gating, all 11 sections, Overview-first, Quick Find, lazy diagnostics, report download, Basic reset, and 390px mobile layout.
- WCAG 2.1 A/AA audit on tested pages: no violations detected.
- Live app-entry audit: 58/58 routes passed, 0 failed routes, 0 console errors, and 0 failed requests.
- Cloudflare parsed 2 redirect rules and 7 response-header rules, uploaded the changed assets, and reported `Success: Your site was deployed!`.
- GitHub CodeQL security analysis for commit `7ea917d...` completed successfully.

The supplied baseline report showed 111/121 passing checks, 10 warnings, 0 issues, a clipped Stories heading, 17 small targets, and 16.9-second current-session LCP. The later browser preview runs recorded much faster current-session LCP observations (132–156 ms on those runs), 0 slow resources, 0 duplicate resource URLs, and no document layout shifts. These are local browser-session observations, not field Web Vitals or a production-user percentile; do not present them as such.

### Deployment/test boundary

The Chromium, Control Panel, WCAG, and 58-app entry checks ran against the generated Pages build in Cloudflare's build environment before asset upload. Cloudflare independently confirmed successful publication and the same deployment as canonical production. This release log does not claim a separate, manually operated external browser session against the public domain.

Earlier candidate builds failed before upload while stale eager-SRI assumptions and the Panel Settings-reopen behavior were being corrected. Those attempts did not replace production. The final candidate above passed all gates and became canonical.

### Ongoing production release rules

- Commits affecting site source and build scripts on `main` trigger Cloudflare Pages production publishing.
- Markdown-only changes matching `*.md` are excluded from Pages builds.
- `CURIOID Pages Build and QA` and `CURIOID Fast Patch Artifact Preflight` remain manual QA/preflight workflows, not production publishers.
- Do not use Wrangler Direct Upload against this Git-integrated Pages project.
