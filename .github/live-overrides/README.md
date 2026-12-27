# CURIOID immediate Pages overrides

This directory is the small-change release lane for the live Cloudflare Pages site.

## Make a fast live change

1. Place the replacement file here using its path relative to the Pages site root.
2. Keep the same filename and directory as the file already deployed. For example:
   - runtime/diagnostics/health-check.js
   - homepage-refinement.css
   - homepage-refinement.js
3. Commit and push the change to main.

The CURIOID Pages Fast Patch workflow then:
- downloads the latest verified hostname-root Pages artifact;
- copies only the override files into that output;
- refreshes local Subresource Integrity values;
- refreshes the lazy Health Check SHA-384 pin and cache key when that module changes;
- bumps the offline shell cache so installed clients can receive the replacement;
- runs the diagnostics integrity check;
- deploys directly to Cloudflare Pages with Wrangler, without running Astro or rebuilding the website;
- verifies the live homepage, all 58 app routes, and all 58 WebP thumbnails.

Wrangler uses Pages content hashes, so unchanged assets can be reused rather than uploaded again.

## Boundaries

- Only replace an existing file in the latest full-release output.
- Allowed files: JavaScript, CSS, JSON, web manifests, SVG, common raster images, text/XML and font files.
- Maximum 10 MiB per file and 20 MiB per patch batch.
- HTML, _headers, _redirects, service-worker source, new routes, and structural changes are intentionally excluded. The applicator rejects service-worker JavaScript, _headers and _redirects even where their filename extension would otherwise be allowed. Put those changes in the source/archive and use the full direct-release workflow.
- Do not put credentials, visitor information, or private data in this directory.
- Keep an override here until its change is merged into the main CURIOID source archive. Full builds reapply retained overrides, so the hotfix does not silently disappear.

## One-time release credential

GitHub Actions needs a repository secret named CLOUDFLARE_API_TOKEN. These static overrides use the fast artifact workflow; they do not invoke the full Astro build. Create a Cloudflare Account API token with Account / Cloudflare Pages / Edit permission and add it under the repository's Settings, Secrets and variables, Actions. The account ID is already configured in the workflows. Without this secret, the full-release workflow can still build and save its verified root artifact, but it does not deploy. The fast-patch workflow still validates and saves the patched artifact, then clearly skips the publish step. It never claims a change is live until Wrangler deploy and public verification succeed.

See the repository workflows:
- .github/workflows/pages-direct-release.yml for full source releases.
- .github/workflows/pages-fast-patch.yml for immediate static patches.
