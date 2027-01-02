# CURIOID

- **Live website:** https://stelioswinters.github.io/
- **Hosting:** GitHub Pages (public repository, free plan)
- **Source repository:** https://github.com/stelioswinters/curioid
- **Publisher repository:** https://github.com/stelioswinters/stelioswinters.github.io
- **Production workflow:** [Publish CURIOID on GitHub Pages](https://github.com/stelioswinters/stelioswinters.github.io/actions/workflows/publish-curioid-github-pages.yml)
- **App routes:** `/apps/<app-id>/`
- **Workbench:** `/workbench/`
- **Creator page:** https://stelioswinters.github.io/creator/

CURIOID is published as a static site from the canonical source repository using GitHub Actions and GitHub Pages. Production releases are built and tested before the Pages artifact is deployed. The generated site contains no third-party edge Worker, custom host-header configuration, or hosting-provider runtime dependency.

See [GITHUB-PAGES.md](GITHUB-PAGES.md) for the production publishing and verification runbook.
