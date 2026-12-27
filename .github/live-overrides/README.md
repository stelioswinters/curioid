# CURIOID immediate Pages overrides

This directory stores carefully scoped replacements for existing static assets in the hostname-root Cloudflare Pages output.

## Apply a small static change

1. Place the replacement file here using its path relative to the Pages site root.
2. Keep the same filename and directory as the file already deployed. For example:
   - `runtime/diagnostics/health-check.js`
   - `homepage-refinement.css`
   - `homepage-refinement.js`
3. Commit the change to `main`.

The Cloudflare Pages Git integration now publishes production commits from `main`. Its build command runs `.github/scripts/build-curioid-pages.sh`, which applies retained overrides after the Pages hostname-root rewrite and before final integrity checks. When a Health Check module is replaced, the applicator refreshes the lazy-loader SHA-384 pin, its content-hash cache key, dependent HTML SRI, and the offline shell cache.

**Important:** this Pages project remains Git-integrated. The current reliable production path is Cloudflare's Git build on `main`, so a commit currently triggers the full build and browser QA. Do not use Wrangler Direct Upload against this Git-integrated project.

## Boundaries

- Only replace an existing file in the latest full-release output.
- Allowed files: JavaScript, CSS, JSON, web manifests, SVG, common raster images, text/XML and font files.
- Maximum 10 MiB per file and 20 MiB per patch batch.
- HTML, `_headers`, `_redirects`, service-worker source, and new routes require a source change in `CURIOID.zip` or the relevant build helper.
- Do not put credentials, visitor information, or private data in this directory.
- Keep an override here until its change is migrated into `CURIOID.zip`. Full builds reapply retained overrides, so the change does not silently disappear.

## Verification

- Automatic production publishing: Cloudflare Pages Git integration, `main` branch.
- Preview deployments: disabled.
- `CURIOID Pages Build and QA`: manual full-build artifact verification only.
- `CURIOID Fast Patch Artifact Preflight`: manual patch/integrity/Chromium preflight only. Its artifact is not a production deployment.

No GitHub Actions `CLOUDFLARE_API_TOKEN` secret is required for the normal Cloudflare Git-integrated production build.
