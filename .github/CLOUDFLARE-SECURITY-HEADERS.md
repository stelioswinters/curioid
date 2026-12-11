# CURIOID production delivery: Cloudflare configuration

## Current candidate and delivery status — v0.1.622 — 2026-12-10

- **Production source:** GitHub `main` remains v0.1.621 at `d20f7305972ff26100b237c70293bf4bafee7a42`. The v0.1.622 candidate is on `fix/echonoise-healthcheck-source-audit-20261210` in draft PR [#55](https://github.com/stelioswinters/curioid/pull/55); it is not merged or deployed. The last previously verified Pages baseline is commit `c3864e0c1908d07d8138660143df4dd179ad2013`, Actions run [48121110199](https://github.com/stelioswinters/curioid/actions/runs/48121110199).
- **Pages artifact parity:** the previous v0.1.621 Pages package matched its then-current 96 public files byte-for-byte. This is historical and does not prove that the v0.1.622 candidate is deployed or that the custom domain is current.
- **Custom-domain status:** not independently verified. Search-index snapshots from 2026-12-08 surface v0.1.615 at the homepage and v0.1.617 at `/index.html`, but these are crawler captures, not confirmation of the current HTTP response. Direct challenge-free retrieval is unavailable in this session due Cloudflare/network restrictions. Treat delivered domain HTML, worker/assets, cache behavior and response headers as unknown until an owner-side browser or authorized origin path verifies them.
- **Repository maintenance:** the combined candidate contains 119 tracked files, including `.github/` verification and backup workflows, tests, release inventory, security documentation and `.gitignore`. The cleanup workflow is manual-only and age-limited.
- **Open release gates:** exact-head `.622` push and PR workflows both passed, including Chromium/offline acceptance and the source archive. Production custom-domain/header/cache verification is still unverified behind the Cloudflare challenge. Physical device, two-device DUO/TURN, screen-reader/zoom and human playtesting remain separate.
- No DNS, Cloudflare security/cache rule, response-header policy or visitor data was changed in this audit.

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


## Exact v0.1.622 candidate verification — 10 December 2026

- Candidate commit: `ca44d6b853479c18dc29beaa36b708f323c23e63`, draft PR #55.
- Push run [#48524222184](https://github.com/stelioswinters/curioid/actions/runs/48524222184) and pull-request run [#48524231661](https://github.com/stelioswinters/curioid/actions/runs/48524231661) both passed.
- Exact-head tests: 81/81 Node cases, 669/669 static release assertions, Chromium 61 routes/15 aliases, offline reload across seven categories, zero first-party HTTP failures. Health Check: 172 passed, 0 failures, 12 warnings.
- The production-domain probe was skipped explicitly because the Cloudflare challenge remains. Branch CI does not verify custom-domain HTML, root/nested workers, cache behavior or response headers. Production `main` remains v0.1.621; no merge or deployment occurred.
