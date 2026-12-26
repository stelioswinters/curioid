# CURIOID Cloudflare Pages mirror

CURIOID has two publishing targets:

- Primary site: https://stelioswinters.com/curioid/
- Alternative Pages link: https://curioid.pages.dev/

The Pages project is named `curioid` and is connected to `stelioswinters/curioid` on the `main` branch. It uses `.github/scripts/build-curioid-pages.sh` and publishes `website/v2/dist`.

The Pages build starts from the same `CURIOID.zip` source archive as the primary deployment. It runs the shared source preparation and live-polish steps, builds Astro, generates all app thumbnails, runs the same browser acceptance and app-entry checks, and verifies the Stillwater app route and thumbnail.

The Pages output is nested under `/curioid/` to preserve the existing base URL, internal app links and service-worker scope. The hostname root redirects to `/curioid/`. The deployed pages keep the primary-site canonical URLs, so the Pages link is an operational mirror rather than a second SEO identity.

Stillwater is part of the shared app catalog:

- App route: `/curioid/apps/stillwater/`
- Game asset: `/curioid/games/stillwater.html`
- Thumbnail: `/curioid/app-thumbnails/stillwater.webp`

Do not remove the Pages build helper or point this project back to the retired `curioid.github.io` source repository.