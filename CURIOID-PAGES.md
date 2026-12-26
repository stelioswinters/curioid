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
