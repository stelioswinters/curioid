# CURIOID production guide

CURIOID is published through Cloudflare Pages and on its primary custom domain.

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

A source or build-script commit on `main` starts the production build. Markdown-only changes are excluded by the Pages project configuration, so documentation edits do not create a new site deployment.

The build extracts the source archive, prepares the Astro project, applies the shared UI and diagnostics updates, builds the site, checks its types and assets, and runs browser acceptance and the 58-app entry audit. The build must pass before Cloudflare uploads the site.

Do not use Wrangler Direct Upload for this Git-integrated Pages project. The manual GitHub artifact workflows are for validation only and do not publish production.

## Latest confirmed production release

- Deployment: `bc611217-744e-4ed3-b76d-7e74dcad0e74`
- Source commit: `e7c0dbae36e7c99941ee942efe41faa113c46da765e35a96fdc8cea1c0ccb56c`
- Release date: 27 December 2026
- Status: build and deployment succeeded; Cloudflare marked this deployment as canonical.
- Public deployment alias: `https://bc611217.curioid.pages.dev/`

The release includes the homepage and Control Panel fixes, the root-based release marker, the source and compiled-output audits, and the production-session diagnostics workflow.

### Build and route verification

- Source audit: 492 text files, 209 JavaScript files syntax-checked, 24 JSON/map files parsed, no em dashes outside the protected DUO originals.
- Dependency audit: 0 reported vulnerabilities.
- Astro build: 64 pages generated.
- Astro checks: 351 files, 0 errors, 0 warnings, 155 hints.
- Browser acceptance and Control Panel checks passed.
- App-entry audit: 58 of 58 routes passed, with 0 console errors and 0 failed requests.
- CodeQL completed successfully.

### First production-session measurements

The live session report was generated against this exact commit with Chromium. It contains 10 cold and warm samples across the homepage (desktop and mobile), Workbench, Doors98 and Stillwater.

- Homepage desktop: cold TTFB 95 ms, LCP 464 ms; warm TTFB 17 ms, LCP 160 ms.
- Homepage mobile: cold TTFB 41 ms, LCP 228 ms; warm TTFB 17 ms, LCP 160 ms.
- Workbench: cold TTFB 79 ms, LCP 228 ms; warm TTFB 34 ms, LCP 68 ms.
- Doors98: cold TTFB 173 ms, LCP 340 ms; warm TTFB 22 ms, LCP 72 ms.
- Stillwater: cold TTFB 104 ms, LCP 220 ms; warm TTFB 19 ms, LCP 52 ms.
- All sampled CLS values were 0.000. The route sessions recorded no long tasks.
- Browser errors: 0 console errors, 0 page errors, 0 failed same-origin requests and 0 same-origin HTTP errors.

These are synthetic browser measurements from a GitHub-hosted runner. They describe the production response and assets from that runner's location; they are not field-user percentiles or real-user monitoring.

### Independent production response-header probe

The production-session report performs direct Node HTTP requests outside the browser and its service worker. It compares a one-byte range request with an ordinary GET on the stable Pages hostname, checks the unique deployment alias, and probes the primary custom domain. It records the actual returned values for HSTS, X-Frame-Options, Referrer-Policy, Permissions-Policy, Content-Security-Policy and X-Content-Type-Options, plus Cloudflare edge status headers. It also retrieves the public edge-policy JSON so the expected configuration can be compared with the headers actually sent.

### Health Check findings

The first production Health Check recorded 115 of 121 checks passed, 6 warnings and 0 failures. The 58 app routes and 58 thumbnails all passed.

- Three security-header warnings reported that frame-embedding restrictions, Permissions-Policy and HSTS were not visible to the probe. The build-time policy validator already requires all three. The Health Check was fetching the canonical URL instead of the active page URL, which could make this a cross-origin header-visibility problem. The next release changes the probe to fetch the current page URL from the same origin and verifies that behavior in the build.
- WebGPU returned no adapter in the test browser. WebGPU is optional and WebGL/software rendering remains available.
- The WebAssembly compile canary was blocked by the site's restrictive CSP. This is expected policy behavior; the fallback remains available.
- The performance warning captured one 54 ms animation frame during the diagnostics interaction, with 0 ms reported main-thread blocking. This is a synthetic current-session observation, not an app-route long task or field INP result.

The latest warning correction should be considered resolved only after the next live Health Check confirms the three security headers are readable. Do not weaken CSP or the required response-header policy just to suppress capability warnings.

## Production session measurements

The production session diagnostics workflow runs Playwright against `https://curioid.pages.dev/`. It waits until the public release marker identifies the exact Git commit being tested, then records cold and warm desktop/mobile homepage loads plus focused Workbench, Doors98 and Stillwater loads. It also runs the live Site Control Panel Health Check and stores the full check inventory, warnings, failures and performance evidence as a workflow artifact.

The marker is published at `/curioid-release.json` and also at `/.well-known/curioid-release.json`. The root-level copy is the primary check. Both include the Pages commit, branch, site version and build timestamp so a report can be matched to the deployed release.

These are synthetic browser sessions against the live production site. They measure real production assets and responses from the GitHub-hosted runner's location, but they are not field-user percentiles or real-user monitoring. No visitor form data or saved project content is collected.

Open the GitHub Actions workflow named **CURIOID Production Session Diagnostics** to inspect the run summary and download the complete JSON/Markdown report. The workflow can also be started manually.

## Edge security on the primary domain

The `curioid-edge-security` Worker handles the primary custom-domain paths `stelioswinters.com/curioid` and `stelioswinters.com/curioid/*`. It reads the published policy from `/curioid/edge-security-policy.json` and applies the required security headers. This Worker is separate from the Pages deployment, so a Pages build does not deploy Worker code.

## Running the checks

From the repository root:

```bash
bash .github/scripts/build-curioid-pages.sh
```

The build includes source syntax and JSON checks, the Astro build and accessibility checks, security and integrity checks, browser tests, and the app-entry audit. A release is complete only when Cloudflare reports both build and deploy as successful and the expected commit is the canonical deployment.

## Release notes

Keep this file focused on the current publishing setup and the latest confirmed release. Record failures only when they change the next action. Do not copy temporary build logs or treat a queued deployment as a published release.
