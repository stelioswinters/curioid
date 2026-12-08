# CURIOID production delivery: Cloudflare configuration

## Current source and delivery audit — 2026-12-08

- **Canonical source release:** v0.1.620. The user uploaded the complete public source ZIP to GitHub `main` at commit `d3bdbf2eee3b5086c6a1f8919d343aa8d91832d2`.
- **GitHub Pages source artifact:** workflow run [#48065827558](https://github.com/stelioswinters/curioid/actions/runs/48065827558) completed its build and deployment successfully. The downloaded Pages artifact contains all 96 public source files byte-for-byte, plus one generated Jekyll stylesheet.
- **Custom-domain mismatch:** a fresh page extraction from `https://stelioswinters.com/curioid/` still showed v0.1.617 and 62 Experiences while the Pages artifact contained v0.1.620. This establishes that the custom-domain response was stale at audit time, but it does not identify whether Cloudflare cache, a different origin, a browser service worker or another delivery path caused it. No DNS, Cloudflare security, cache or response-header settings were changed.
- **Hidden source files:** the GitHub web upload omitted `.github/` and `.gitignore`. Backup branch `backup/main-before-live-audit-2026-12-08` preserves the uploaded main head. PR [#52](https://github.com/stelioswinters/curioid/pull/52) restores the 114-file source/release tree, the release-verification workflow, security notes, test suites and Git ignore rules.
- **Workflow safety:** the all-completed-runs scheduled cleanup was replaced on the audit branch by a manual-only workflow requiring an exact confirmation phrase and selecting only completed runs older than 30 days.
- **Release history:** the homepage v0.1.620 release entry is now visible before the v0.1.617 entry. The root service-worker digest for `index.html` is synchronized with the exact GitHub Actions-computed homepage bytes.
- **Runtime integrity finding:** Chromium Health Check found one mismatch in the separate `SHARED_PREFETCH_ASSETS` stylesheet hash. The stylesheet bytes, loader SHA-256/SRI and worker manifest agreed; only the prefetch entry was stale. The prefetch hash is corrected and the homepage runtime SRI/URL plus root worker pins have been recalculated from CI-produced digests. A permanent Node regression and two release-verifier assertions now check shared prefetch hashes against the root worker manifest.
- **Current acceptance:** the static release verifier and Node suites pass on the corrected candidate; Chromium acceptance is rerunning. The Cloudflare Pages branch preview has built successfully, but the custom-domain response, real two-device DUO, physical Android/iOS and owner-side response headers remain separate checks.
- No Cloudflare zone rules, DNS, cache behavior, browser storage or visitor data have been changed.

## Historical pre-merge candidate snapshot — 2026-12-08

- Unified source branch: `integration/curioid-final-2026-12-08`.
- Candidate release identity: **v0.1.617**, combining the latest verified Health Check/release-integrity work with the DUO session-invite authentication work.
- The old candidate text below is retained for audit history only. It is superseded by the merged-release status above.

## Previous verified baseline — 2026-12-07 (historical snapshot)


This note is an owner-side operations runbook for Cloudflare delivery and response-header configuration for `https://stelioswinters.com/curioid/`.

**Current verified release state (2026-12-07):**
- GitHub `main` is **v0.1.615** at commit `0c0babc7e8e2cde4281f6d8a4bd54060e20afca1`; the public homepage currently reports v0.1.615.
- PR #45 contains the v0.1.616 Health Check, offline-shell and update-lease repairs. Its exact head `275d143d2f22b0f53c8a008fa75fad8638c7ec9d` passed both the push and pull-request full workflows (#1085 and #1086), including static release integrity and Chromium browser acceptance. It is still an open PR, not merged or deployed.
- The candidate browser Health Check reports 161 passes, 13 warnings and 0 failures. The 13 warnings include a response-security-header diagnostic, but the automated live Pages probe is challenged and cannot establish the exact headers delivered to normal visitors.
- No Cloudflare account connection or owner-side settings tool is available in this repository session. No Cloudflare settings, DNS records, cache rules, browser caches or user data were changed.

## Verified production symptoms and evidence limits

- The public homepage version is verified as v0.1.615, matching current GitHub `main`.
- The GitHub Actions live probe has received HTTP 403 with `cf-mitigated: challenge`. Cloudflare documents this header as a reliable signal that a Challenge Page was returned; such a response can be HTML even when the requested resource is JavaScript or another asset.
- Because the live probe is challenged, the current delivered service-worker bytes, manifest-pinned asset bytes and production response headers are **not independently verified**. A green source/browser workflow is not proof of production delivery.
- Older v0.1.601-era reports described an inactive service worker, edge-transformed HTML, intermittent asset failures and CSP hash mismatches. Treat those as historical reports, not as confirmed current symptoms until reproduced against the current published release.
- The repository root currently has no `_headers`, `wrangler.toml`, `CNAME` or `_redirects` file. Do not add a root `_headers` file and assume it will configure this deployment; GitHub Pages does not process that file. Identify the actual publishing/origin path before making repository-side hosting changes.

The runbook below is a checklist for an authorized Cloudflare zone owner. It does not imply that any listed rule is currently present or that a suggested expression is safe to apply without inspecting the triggering Security Event first.

## 1. Identify the security feature issuing the challenge

In Cloudflare Dashboard, open **Security → Events** and inspect the events for the affected CURIOID requests. Use the Ray ID and timestamp printed in the GitHub Actions live-verification log. Check the **Service** field to identify which product or rule issued the challenge.

Do not create a blanket allow rule or disable all security features without identifying the source.

If a WAF managed rule, rate-limit rule, or Super Bot Fight Mode is causing a false positive, create a narrowly scoped Skip rule for the affected public asset requests and skip only the specific feature that generated the challenge. A suitable path/method scope to start from is:

```
(http.host eq "stelioswinters.com"
 and starts_with(http.request.uri.path, "/curioid/")
 and http.request.method in {"GET" "HEAD"})
```

Use that expression only after confirming the triggering service in Security Events. Keep unrelated WAF protections enabled. Cloudflare's Skip action supports selected Ruleset Engine products, but **Bot Fight Mode cannot be bypassed with a custom Skip rule**; if that is the source, use the relevant Bot Fight Mode settings or a supported bot-protection configuration instead.

References:
- https://developers.cloudflare.com/cloudflare-challenges/challenge-types/challenge-pages/detect-response/
- https://developers.cloudflare.com/waf/custom-rules/skip/
- https://developers.cloudflare.com/waf/feature-interoperability/

## 2. Stop edge transformations from changing CURIOID HTML

The browser report found HTML responses whose bytes differ from the source and whose inline CSP hashes no longer match.

For requests matching:

```
(http.host eq "stelioswinters.com"
 and starts_with(http.request.uri.path, "/curioid/"))
```

turn **Rocket Loader off** and disable any HTML/JavaScript minification or response transformation that rewrites script bodies or inline markup. Do not weaken the page CSP or replace its script hashes to hide an edge-transformation problem.

Cloudflare Configuration Rules support turning Rocket Loader on or off for matching requests:
https://developers.cloudflare.com/rules/configuration-rules/settings/

## 3. Prevent stale shell and HTML delivery

Create a **Cache Rule** above broader caching rules, matching CURIOID's homepage, standalone HTML documents, and offline worker scripts:

```
(http.host eq "stelioswinters.com"
 and starts_with(http.request.uri.path, "/curioid/")
 and (
   http.request.uri.path eq "/curioid/"
   or http.request.uri.path eq "/curioid/index.html"
   or ends_with(http.request.uri.path, ".html")
   or ends_with(http.request.uri.path, "/service-worker-current.js")
   or http.request.uri.path eq "/curioid/hypnograft/sw.js"
 ))
```

Action: **Bypass cache**.

The worker and HTML documents must converge on one release identity. The content-hashed static assets can retain normal CDN caching; do not rewrite their bytes.

## 4. Add missing response security headers

GitHub Pages does not process a repository `_headers` file. Configure these at Cloudflare using **Rules → Transform Rules → Response Header Transform Rules** (or the corresponding supported origin configuration).

Scope the rule to `stelioswinters.com/curioid/*`. Exclude Cloudflare Challenge Page responses so the transform does not break the challenge itself. Cloudflare documents this exclusion:

```
not cf.response.error_type in {"managed_challenge" "iuam" "legacy_challenge" "country_challenge" "precursor_interstitial"}
```

Add or set the following headers where appropriate:

| Header | Value |
|---|---|
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=(), usb=(), bluetooth=(), serial=(), hid=()` |
| `X-Permitted-Cross-Domain-Policies` | `none` |
| `Content-Security-Policy` | `frame-ancestors 'self'` |

Enable Cloudflare's managed security-header transform if suitable for the zone; review existing policies first. The additional CSP header above is only the framing restriction. **Do not replace the per-document CSP** that contains the existing `script-src`, SRI and inline-script hashes.

Set HSTS (`Strict-Transport-Security: max-age=31536000`) only while this hostname is permanently served over HTTPS. This conservative value intentionally omits `includeSubDomains` and `preload`.

References:
- https://developers.cloudflare.com/fundamentals/reference/policies-compliances/content-security-policies/
- https://developers.cloudflare.com/cloudflare-challenges/challenge-types/challenge-pages/additional-configuration/

## 5. Verify the actual public release

Only after an owner-authorized Cloudflare change and a separately verified publication, validate the **actual current release identifier**. Do not hard-code an old release number into a permanent rule or check.

1. `/curioid/` and `/curioid/index.html` return HTTP 200 to a normal browser and identify the same release as the approved source commit.
2. `/curioid/service-worker-current.js?release=<release>` returns JavaScript, not a Challenge Page or 404; the worker declares the matching `RELEASE_ID`.
3. `/curioid/hypnograft/sw.js?release=<release>` returns the matching nested worker.
4. All current root and nested worker manifest assets return successfully and match their declared SHA-256 digests.
5. Every published HTML document's inline script hashes still match its document CSP.
6. Response headers are inspected on successful, non-challenge responses. Confirm Referrer-Policy, Permissions-Policy, framing restriction and cross-domain policy headers; verify HSTS only when the hostname is permanently served over HTTPS.
7. Health Check reports an active root service worker and a complete current shell cache. Then open the catalogue, standalone pages, project controls, DUO flows and representative operating-system apps.
8. Test a new normal browser session and an existing browser session with saved local data. Confirm the release transition does not clear or overwrite local user data.

A release candidate's GitHub Actions success is source/browser evidence only. Keep the production delivery status marked **unverified** until the custom-domain response, worker and manifest-pinned assets have been checked from a non-challenged owner-authorized browser/session.

Do not clear Browser Vault, IndexedDB, localStorage, OS packages or backup records as a troubleshooting shortcut. A deployment repair should preserve existing user data.
