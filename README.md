# CURIOID

- Primary live site: https://stelioswinters.com/curioid/
- Cloudflare Pages alias: https://curioid.pages.dev/
- GitHub source: https://github.com/stelioswinters/curioid
- Primary custom-domain publisher: GitHub Actions workflow `Deploy CURIOID`
- Cloudflare Pages publisher: Cloudflare Pages project `curioid`, production branch `main`
- App routes: `/apps/<app-id>/`
- Workbench: `/workbench/`

The two live URLs are separate publishing targets. The custom-domain site uses the `/curioid/` path and the `curioid-edge-security` Worker. The Pages alias uses hostname-root routes and the generated Pages middleware.
