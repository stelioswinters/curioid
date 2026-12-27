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

- Deployment: `320e8a96-3b91-4a53-aa2b-3d013adc4c09`
- Source commit: `7ea917d0f53e36bb033edb5b4d856bfd64ed2eae98bf0a4064675954c802512b`
- Release date: 27 December 2026, 11:32 UTC
- Status: build and deployment succeeded; Cloudflare marked this deployment as canonical.

The release included the homepage usability changes, lazy loading for the Expert Control Panel, Health Check recovery, safer static caching, and the Settings/Control Panel dismissal fix.

### Checks completed for that release

- Dependency audit: 0 reported vulnerabilities.
- Astro build: 64 pages generated.
- Astro checks: 351 files, 0 errors, 0 warnings, and 155 hints.
- Final HTML and asset integrity: 81 HTML pages, 134 local SRI references, and no missing local assets or SRI mismatches.
- Browser acceptance: homepage, Basic/Expert mode, keyboard focus, narrow-screen layout, offline interactions, and 10 core app routes passed.
- Control Panel browser checks passed, including lazy loading, all 11 sections, search, report download, mode changes, and mobile layout.
- WCAG audit: no rule violations on the tested pages.
- App-entry audit: 58 of 58 routes passed, with 0 console errors and 0 failed requests.
- CodeQL completed successfully for the deployed commit.

These browser and route checks ran against the production build in Cloudflare's build environment before upload. The release record confirms publication; it does not represent a separate manual browser session against every live route.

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
