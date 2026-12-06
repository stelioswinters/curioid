# CURIOID production delivery: Cloudflare configuration

This note is for the owner-side Cloudflare configuration of the static GitHub Pages site at `https://stelioswinters.com/curioid/`.

**Important:** this repository contains the v0.1.601 source and release verifier, but it does not contain a Cloudflare account connection or a site-publishing workflow. No Cloudflare settings, DNS records, browser caches or user data were changed by this repository update.

## Verified production symptoms

- The v0.1.601 source release passes the repository's 556 static release checks.
- The live GitHub Actions probe receives HTTP 403 with `cf-mitigated: challenge` from Cloudflare. Cloudflare documents this header as the reliable signal that a Challenge Page was returned; such responses use `text/html` even when the requested resource is JavaScript or another asset.
- The supplied browser report records no active CURIOID service worker, no current v0.1.601 shell cache, intermittent first-party asset fetch failures, edge-transformed HTML, and inline-script CSP hash mismatches.
- These symptoms mean the live delivery path is not yet verified. Do not treat a successful source-only build as proof that the published site works.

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

After the Cloudflare changes and the v0.1.601 deployment are published, verify all of the following from a normal browser session and from the release workflow:

1. `/curioid/` and `/curioid/index.html` both return HTTP 200 and identify `v0.1.601`.
2. `/curioid/service-worker-current.js?release=v0.1.601` returns JavaScript, not an HTML challenge or 404; the worker declares `RELEASE_ID = 'v0.1.601'`.
3. `/curioid/hypnograft/sw.js?release=v0.1.601` returns the matching nested worker.
4. All 61 root and 29 nested worker manifest assets return successfully and match their declared SHA-256 digests.
5. Each published HTML document's inline script hashes still match its CSP.
6. Health Check reports an active root service worker and a complete current shell cache; then open and exercise the catalogue, standalone pages, and project controls.

Do not clear Browser Vault, IndexedDB, localStorage, OS packages or backup records as a troubleshooting shortcut. A deployment repair should preserve existing user data.
