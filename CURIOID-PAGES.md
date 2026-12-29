# CURIOID production guide

CURIOID has two production publishing targets. They share the same source archive and main branch, but the URLs are published by separate pipelines.

- Primary custom-domain site: https://stelioswinters.com/curioid/ . The GitHub Actions workflow named "Deploy CURIOID" builds the path-based site and publishes it through GitHub Pages. The Cloudflare Worker named "curioid-edge-security" handles only the /curioid and /curioid/* routes and applies the generated edge security policy. The personal-site root at https://stelioswinters.com/ is not part of this deployment.
- Cloudflare Pages alias: https://curioid.pages.dev/ . The Cloudflare Pages project named curioid publishes a root-based build through .github/scripts/build-curioid-pages.sh. Its routes are rewritten for the site root, so it is a separate deployment target, not the origin behind /curioid/.

## Live addresses

- Pages site: https://curioid.pages.dev/
- Primary site: https://stelioswinters.com/curioid/
- Source repository: https://github.com/stelioswinters/curioid

The Pages hostname is the site root. Its main routes are `/`, `/workbench/`, `/apps/<app-id>/`, and `/games/<game-file>`. The Pages build converts the source archive's primary-domain paths to root-based Pages paths. Old Pages links beginning with `/curioid/` redirect to the matching root route.

## How production publishes

- Cloudflare Pages project: `curioid`
- Production branch: `main`
- Build command: `bash .github/scripts/build-curioid-pages.sh`
- Published directory: `website/v2/dist`
- Node.js: `22.23.5`
- Source archive: `CURIOID.zip`

A source or build-script commit on `main` starts the Cloudflare Pages build. Markdown-only changes are excluded by the Pages project configuration, so documentation edits do not create a new Cloudflare Pages deployment.

The primary custom-domain publisher is the GitHub Actions workflow `Deploy CURIOID`. It runs automatically when `CURIOID.zip`, `.github/scripts/**`, `.github/fast-patch/**`, `.github/edge-worker/**`, `.github/overlays/**`, `.github/live-overrides/**`, or the deploy workflow changes on `main`. It runs the homepage, interaction, CSP, diagnostics, mobile layout, and app-entry browser acceptance tests before publishing the /curioid/ site. Markdown-only updates do not start a site build.

The build extracts the source archive, prepares the Astro project, applies the shared UI and diagnostics updates, builds the site, checks its types and assets, and runs browser acceptance and the 58-app entry audit. The build must pass before Cloudflare uploads the site.

Do not use Wrangler Direct Upload for the Git-integrated Cloudflare Pages project. The `Deploy CURIOID` workflow does publish the primary GitHub Pages path at `https://stelioswinters.com/curioid/`; it is not merely an artifact-validation workflow. Other workflows that only upload test artifacts do not publish production.

## Latest confirmed production release

- Deployment: `8576f12f-128b-4c53-9461-13a1b6fe1357`
- Source commit: `e9bc2e1cbc817a5506085507e5001485ecfe631e389b528a2c7a4e0dcc18a985`
- Release date: 27 December 2026
- Site version: `0.3.651`
- Status: Cloudflare build and production deployment succeeded; this is the canonical Pages deployment.
- Public deployment alias: https://8576f12f.curioid.pages.dev/
- Pages Functions middleware: detected at repository-root `/functions`, compiled successfully and active in production.
- Production-session workflow: GitHub Actions run `52141076884`, completed successfully against this exact commit.

### Build and route verification

- The build's interactive live app-entry audit passed 58 of 58 catalogue apps, with zero failed entries, zero console errors and zero failed requests.
- Browser acceptance passed for homepage navigation, Basic/Expert mode, keyboard focus, 320px layout, offline interaction, Workbench search, Escape recovery and 10 core app routes.
- App route safety: 58 of 58 catalogue routes resolve within the active CURIOID origin and base path.
- App route delivery: 58 of 58 returned successful HTML responses with titles.
- Thumbnail integrity: 58 of 58 passed MIME, byte-length, origin and RIFF/WEBP signature checks.
- Runtime LISTEN/WORK/EXPERIMENT taxonomy: `pendulum-choir` is in LISTEN, `espen-pro` is in WORK, and `gravity-garden`, `impossible-objects` and `kineta-hyperion` are in EXPERIMENT. The build helper updates and verifies every matching homepage card placement.

### Latest production-session measurements

Ten synthetic cold and warm Chromium sessions were measured against the live production hostname.

| Route/session | Cold TTFB | Cold LCP | Warm TTFB | Warm LCP |
| --- | ---: | ---: | ---: | ---: |
| Homepage desktop | 67 ms | 304 ms | 18 ms | 144 ms |
| Homepage mobile | 33 ms | 248 ms | 18 ms | 128 ms |
| Workbench | 40 ms | 152 ms | 18 ms | 56 ms |
| Doors98 | 38 ms | 168 ms | 35 ms | 100 ms |
| Stillwater | 27 ms | 128 ms | 31 ms | 240 ms |

- All ten samples recorded CLS 0.000 and zero long tasks.
- Browser errors: zero console errors, zero page errors, zero failed same-origin requests and zero same-origin HTTP errors.
- The Stillwater CSP verification passed on both cold and warm sessions, and no Stillwater CSP violation events were recorded.

These are synthetic browser measurements from a GitHub-hosted runner. They describe the production response and assets from that runner's location; they are not field-user percentiles or real-user monitoring.

### Stillwater Content Security Policy verification

The production audit independently verified the exact three observed style hashes against both the actual response header and Stillwater's own CSP meta policy:

- Cold response: HTTP 200, effective directive `style-src-elem`, all 3 of 3 hashes present; one meta policy, all hashes present.
- Warm response: HTTP 200, effective directive `style-src-elem`, all 3 of 3 hashes present; one meta policy, all hashes present.
- Neither effective style directive contains `unsafe-inline`.
- Stillwater-specific CSP violations: 0.
- Stillwater console errors: 0.

The approved hashes are:

- `sha256-KvYH/VodB6ayGDmCQrwMMEpqZJnbZMkpxbn1nJAtLMQ=`
- `sha256-hSAkS972ubaRwtEpBEPMgN5cJKBdC67q8RZrPRQX0fo=`
- `sha256-LdMsu9tk+yDOKYcyX412RG3lRHN7NNKeDrnqAdiWfGc=`

The global Pages response middleware applies the generated edge policy to actual outgoing responses. Its build-time tests preserve route-specific policies, including the restrictive Doors98 preview CSP. Builds fail if the approved Stillwater inline-style hashes disappear from the built styles, response policy or Stillwater meta policy, or if `unsafe-inline` is introduced into the relevant style directive.

The two CSP events recorded elsewhere in the production session came from the deliberate WebAssembly compile canary in the Health Check page. The production gate counts Stillwater route violations separately and does not misclassify that intentional capability test as a Stillwater regression.

### Production response-header verification

The Pages stable hostname returned HTTP 200 with all six required security headers on both a one-byte Range GET and an ordinary GET. The exact deployment alias also returned HTTP 200 with all six headers:

- `Strict-Transport-Security: max-age=31536000`
- `X-Frame-Options: SAMEORIGIN`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy` restricting camera and microphone to self and disabling the listed device APIs
- `Content-Security-Policy` with restrictive script, object, base, form and frame directives, including the three exact Stillwater style hashes
- `X-Content-Type-Options: nosniff`

The direct Node probe against the primary custom domain received HTTP 403 with `cf-mitigated: challenge` from the GitHub-hosted runner. That challenge response is not the site's application response, so its HSTS value is inconclusive. Do not treat the automated challenge response as proof that the custom-domain application is unavailable or weaken bot protections to bypass this test.

### Latest Health Check findings

The production Health Check returned HTTP 200 and recorded:

- 152 of 156 checks passed.
- 4 warnings.
- 0 failures.
- Duration: approximately 2.1 seconds.
- 58 of 58 app routes and 58 of 58 thumbnails passed.
- Image decode and layout stability passed: 95 images, 94 lazy-loaded, all 95 non-eager images request async decoding, zero missing intrinsic dimensions and zero broken images.
- Resource budget passed: 21 initial resource entries, approximately 755 KB measurable transfer, zero slow resources and zero duplicate URLs.

The remaining warnings are:

- WebGPU adapter discovery: the GitHub-hosted browser has no usable adapter. WebGL and CPU fallbacks remain available.
- WebAssembly compile canary: the global script policy deliberately blocks WebAssembly compilation. JavaScript, WebGL and CPU fallbacks remain available. Keep this restriction unless a real application requirement for WebAssembly is confirmed and the security trade-off is reviewed.
- Duplicate app IDs across 70 homepage card placements: 57 unique apps are present, and repeated appearances are expected cross-category placements. This is a diagnostic false positive for intentional category placement, not a missing or duplicate route.
- Same-origin resource compression evidence: 3 of 143 measurable resources showed encoded-size savings (2%) in this runner's sample. Review text-asset delivery separately from already-compressed media before changing hosting behavior.

Resolved in the 27 December release:
- Intent placement sanity now passes after gravity-garden, impossible-objects and kineta-hyperion were assigned to EXPERIMENT across all matching homepage cards.
- Minimum pointer target size now passes: the two homepage settings checkboxes are enforced at 24×24 CSS px.

Do not weaken the required response-header policy or CSP just to turn expected capability limitations into green checks.

## Production session measurements

The production session diagnostics workflow runs Playwright against `https://curioid.pages.dev/`. It waits until the public release marker identifies the exact Git commit being tested, then records cold and warm desktop/mobile homepage loads plus focused Workbench, Doors98 and Stillwater loads. It also runs the live Site Control Panel Health Check and stores the full check inventory, warnings, failures and performance evidence as a workflow artifact.

The marker is published at `/curioid-release.json` and also at `/.well-known/curioid-release.json`. The root-level copy is the primary check. Both include the Pages commit, branch, site version and build timestamp so a report can be matched to the deployed release.

These are synthetic browser sessions against the live production site. They measure real production assets and responses from the GitHub-hosted runner's location, but they are not field-user percentiles or real-user monitoring. No visitor form data or saved project content is collected.

Open the GitHub Actions workflow named **CURIOID Production Session Diagnostics** to inspect the run summary and download the complete JSON/Markdown report. The workflow can also be started manually.

## Edge security on the primary domain

The `curioid-edge-security` Worker handles the primary custom-domain paths `stelioswinters.com/curioid` and `stelioswinters.com/curioid/*`. It reads `/curioid-release.json` from the separate `https://curioid.pages.dev/` origin, validates the exact production commit, and then fetches the immutable `/edge-security-policy-<commit-sha>.json` generated by that same Pages build. The Worker retries transient lookups and only reuses a stale policy when it has already validated that the stale policy belongs to the exact same release commit. If no verified policy is available, it fails closed instead of serving an unprotected page. This Worker is separate from the Pages deployment, so a Pages build does not deploy Worker code. The Pages build also carries a separate exact hash for the original `/curioid/` service-worker bootstrap alongside the rewritten Pages-root bootstrap. Finalization verifies that hash against the effective policy applied to every nested custom-domain route and its immutable policy copy; this prevents the root-hosted policy from blocking the primary site's service-worker registration.

## Running the checks

From the repository root:

```bash
bash .github/scripts/build-curioid-pages.sh
```

The build includes source syntax and JSON checks, the Astro build and accessibility checks, security and integrity checks, browser tests, and the app-entry audit. A release is complete only when Cloudflare reports both build and deploy as successful and the expected commit is the canonical deployment.

## Release notes

Keep this file focused on the current publishing setup and the latest confirmed release. Record failures only when they change the next action. Do not copy temporary build logs or treat a queued deployment as a published release.
