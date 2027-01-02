# CURIOID GitHub Pages production runbook

## Canonical production

- **Site:** https://stelioswinters.github.io/
- **Hosting:** GitHub Pages
- **Source repository:** `stelioswinters/curioid`, branch `main`
- **Publisher repository:** `stelioswinters/stelioswinters.github.io`, branch `main`
- **Workflow:** `.github/workflows/publish-curioid-github-pages.yml`
- **Creator page:** https://stelioswinters.github.io/creator/
- **App routes:** `/apps/<app-id>/`
- **Workbench:** `/workbench/`
- **PWA scope:** `/`

There is one production origin. Internal links, canonical metadata, sitemap, manifest, release markers, offline service worker and production verification use this root.

## One-time GitHub Pages settings

In the publisher repository, open **Settings → Pages** and verify all three settings before the first GitHub Actions deployment:

1. Under **Build and deployment**, set **Source** to **GitHub Actions**.
2. Under **Custom domain**, remove `stelioswinters.com` and leave the field empty. The repository-level `CNAME` file has already been removed.
3. Keep **Enforce HTTPS** enabled.

The connected GitHub workflow can build and deploy artifacts, but its `GITHUB_TOKEN` cannot change repository Pages administration settings. The workflow checks the deployment URL and will stop rather than falsely report a successful migration if Pages still uses the old domain or publishing source.

## Publishing

1. The workflow checks out the public source repository using its SHA-256 Git object format.
2. It builds CURIOID with the pinned Node.js runtime and runs the required static, accessibility, dependency and browser acceptance checks.
3. The GitHub Pages finalizer rewrites production URLs, regenerates CSP hashes and Subresource Integrity pins, validates every page, and removes hosting-specific Worker/header/redirect artifacts.
4. The workflow preserves the previous creator page at `/creator/`.
5. It validates the complete static publication and its source commit marker.
6. GitHub Actions uploads the exact verified Pages artifact and deploys it to the production Pages environment.
7. A final live check verifies the homepage, release marker, manifest, Doors98, Workbench and creator route.

A green build or an uploaded artifact is not proof of a release. A production release is complete only when the deployment action succeeds and the live release marker contains the exact source commit that was built.

## Security and static-host boundaries

- Every page carries an enforced Content Security Policy meta policy. Inline scripts and route-specific styles are authorized with exact hashes; `unsafe-inline` and `unsafe-eval` are prohibited.
- Subresource Integrity is recalculated after URL and content transforms. The lazy Control Panel and Health Check module pins must match their final bytes.
- The browser service worker remains enabled for offline shell caching and versioned updates. It is a browser feature, not a hosting Worker.
- GitHub Pages is static hosting and does not allow repository-defined response headers, arbitrary server redirects or server-side code. Do not claim that custom HSTS, `X-Frame-Options`, `X-Content-Type-Options` or `Permissions-Policy` headers are configured. The Health Check reports these as host-managed limitations and verifies the available browser-side protections.
- HTTPS enforcement must remain enabled in the GitHub Pages settings.
- Do not weaken CSP or remove hash checks to make the static host pass an audit.

## Release verification

Verify the deployed root, `curioid-release.json`, `manifest.webmanifest`, `apps/doors98/`, `workbench/` and `creator/`. Check that:

- Both release markers identify the same source commit and release version.
- PWA `start_url` and `scope` are `/`.
- All 59 catalogue experiences and their app routes remain present.
- The generated publication contains no legacy hosting references, edge Worker, custom response-header file, edge-policy payload or provider-specific redirect file.
- The creator page remains available at `/creator/`.

## Recovery

- Keep the source repository and previous GitHub Pages branch contents intact. The publishing workflow deploys a separate artifact and does not replace the source archive.
- If an artifact fails validation, do not deploy it. Fix the build/finalizer and rerun the workflow.
- If live verification fails after deployment, inspect the Pages deployment and release marker before attempting another deployment.
- Keep the previous published artifact available in GitHub Actions artifacts during the migration window.

## GitHub Pages plan limits

GitHub Pages is available for public repositories on GitHub Free, but it is not unlimited hosting. Observe the current published site-size, bandwidth, build and acceptable-use limits. Keep CURIOID static, optimize assets and avoid high-frequency deployments. Check GitHub's official Pages documentation if the account plan or limits change.
