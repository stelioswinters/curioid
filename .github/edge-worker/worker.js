const SITE_PREFIX = "/curioid";
const WORKER_SOURCE_FINGERPRINT = "ba9e7d993d795118bf73a059f068e85490f03d7859d001e8b431c9cb7b3b1230";
// The Worker protects the primary custom-domain release, so read both its
// marker and immutable policy from that same origin and path namespace.
// Normal same-zone Worker global fetch reaches the configured origin; do not
// enable global_fetch_strictly_public, which could route these requests back here.
const PRIMARY_SITE_ORIGIN = "https://stelioswinters.com";
const POLICY_PATH_PREFIX = "/curioid/edge-security-policy-";
const RELEASE_PATH = "/curioid/curioid-release.json";
const REQUIRED_HEADERS = [
  "Strict-Transport-Security",
  "X-Content-Type-Options",
  "X-Frame-Options",
  "Referrer-Policy",
  "Permissions-Policy",
  "Content-Security-Policy",
];

// The release marker is cached briefly at the Cloudflare edge and per isolate.
// Its commit and fingerprint identify immutable policy JSON, which can be cached
// for a day. Avoid unique query strings and request no-cache headers: those force
// an origin lookup for every Worker isolate and amplify transient origin failures.
// This release is deployed with the production Pages artifact, not as a separate preview.
// The immutable policy URL includes both the deployed release commit and CSP fingerprint.
let cachedReleaseIdentity = null;
let cachedReleaseExpires = 0;
let cachedReleaseStaleExpires = 0;
let releasePromise = null;
let cachedPolicy = null;
let cachedPolicyRevision = null;
let cachedPolicyFingerprint = null;
let cachedPolicyExpires = 0;
let cachedPolicyStaleExpires = 0;
const policyPromises = new Map();

function sleep(milliseconds) {
  return new Promise(resolve => setTimeout(resolve, milliseconds));
}

// The Pages origin already emits its own _headers policy. During a transient
// policy-metadata lookup failure, serve that origin response only when its
// actual headers independently satisfy the same strict security baseline.
// Never infer protection from the mere fact that the origin returned HTTP 200.
function hasStrictOriginPolicy(response) {
  if (!(response instanceof Response)) return false;
  const headers = response.headers;
  if (REQUIRED_HEADERS.some(name => !headers.get(name))) return false;
  if (!/^max-age=31536000(?:;|$)/i.test(headers.get("Strict-Transport-Security") || "")) return false;
  if ((headers.get("X-Content-Type-Options") || "").toLowerCase() !== "nosniff") return false;
  if ((headers.get("X-Frame-Options") || "").toLowerCase() !== "sameorigin") return false;
  if ((headers.get("Referrer-Policy") || "").toLowerCase() !== "strict-origin-when-cross-origin") return false;
  const csp = headers.get("Content-Security-Policy") || "";
  return csp.includes("default-src 'self'") &&
    csp.includes("base-uri 'self'") &&
    csp.includes("object-src 'none'") &&
    csp.includes("frame-ancestors 'self'") &&
    !/(?:script-src(?:-elem)?|style-src(?:-elem)?)[^;]*'unsafe-inline'/i.test(csp);
}

function createCspNonce() {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function addCspNonce(policyText, nonce) {
  const directives = String(policyText || "").split(";").map(value => value.trim()).filter(Boolean);
  const nonceToken = "'nonce-" + nonce + "'";
  let updated = false;
  for (let index = 0; index < directives.length; index += 1) {
    const parts = directives[index].split(/\s+/);
    const name = parts[0].toLowerCase();
    if (name !== "script-src" && name !== "script-src-elem") continue;
    const sources = parts.slice(1).filter(token => token !== "'none'");
    if (!sources.includes(nonceToken)) sources.push(nonceToken);
    directives[index] = [parts[0], ...sources].join(" ");
    updated = true;
  }
  if (!updated) {
    const fallbackIndex = directives.findIndex(value => value.split(/\s+/, 1)[0].toLowerCase() === "default-src");
    const fallbackSources = fallbackIndex >= 0
      ? directives[fallbackIndex].split(/\s+/).slice(1).filter(token => token !== "'none'")
      : ["'self'"];
    directives.push(["script-src", ...fallbackSources, nonceToken].join(" "));
  }
  return directives.join("; ");
}

function decodeHtmlAttribute(value) {
  return String(value)
    .replace(/&(?:#0*39|#x0*27|apos);/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&");
}

function encodeHtmlAttribute(value, quote) {
  let output = String(value).replace(/&/g, "&amp;");
  return quote === "'"
    ? output.replace(/'/g, "&#x27;")
    : output.replace(/"/g, "&quot;");
}


function hasClosedScriptPolicy(policyText) {
  const directives = String(policyText || "").split(";").map(value => value.trim()).filter(Boolean);
  const effective = directives.find(value => value.split(/\s+/, 1)[0].toLowerCase() === "script-src-elem") ||
    directives.find(value => value.split(/\s+/, 1)[0].toLowerCase() === "script-src") ||
    directives.find(value => value.split(/\s+/, 1)[0].toLowerCase() === "default-src");
  if (!effective) return false;
  const sources = effective.split(/\s+/).slice(1);
  return sources.length === 1 && sources[0] === "'none'";
}

function hasClosedMetaScriptPolicy(html) {
  for (const tag of String(html || "").match(/<meta\b[^>]*>/gi) || []) {
    if (!/\bhttp-equiv\s*=\s*(["'])content-security-policy\1/i.test(tag)) continue;
    const match = tag.match(/\bcontent\s*=\s*(["'])([\s\S]*?)\1/i);
    if (match && hasClosedScriptPolicy(decodeHtmlAttribute(match[2]))) return true;
  }
  return false;
}

function addNonceToMetaPolicies(html, nonce) {
  return html.replace(/<meta\b[^>]*>/gi, tag => {
    if (!/\bhttp-equiv\s*=\s*(["'])content-security-policy\1/i.test(tag)) return tag;
    return tag.replace(/(\bcontent\s*=\s*)(["'])([\s\S]*?)\2/i, (whole, prefix, quote, value) => {
      const policy = addCspNonce(decodeHtmlAttribute(value), nonce);
      return prefix + quote + encodeHtmlAttribute(policy, quote) + quote;
    });
  });
}

async function applyBrowserDocumentNonce(response, request) {
  if (!(response instanceof Response) || response.status !== 200 || !request ||
      request.method !== "GET" || !response.body) return response;
  const contentType = (response.headers.get("Content-Type") || "").toLowerCase();
  const destination = (request.headers.get("Sec-Fetch-Dest") || "").toLowerCase();
  const isDocument = request.mode === "navigate" ||
    destination === "document" || destination === "iframe" || destination === "frame";
  if (!isDocument || !contentType.includes("text/html")) return response;

  const headers = new Headers(response.headers);
  const originalCsp = headers.get("Content-Security-Policy");
  if (!originalCsp) return response;

  // Inspect a clone so a deliberately closed isolated document can pass
  // through byte-for-byte, with its original strict CSP and validators intact.
  const html = await response.clone().text();
  if (hasClosedScriptPolicy(originalCsp) || hasClosedMetaScriptPolicy(html)) {
    // Cloudflare JavaScript Detections honours no-transform. Keep intentionally
    // scriptless frames closed rather than converting 'none' into a nonce grant.
    headers.set("Cache-Control", "private, no-store, no-transform");
    headers.set("X-CURIOID-CSP-Nonce-Mode", "skipped-closed-policy");
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }

  const nonce = createCspNonce();
  headers.set("Content-Security-Policy", addCspNonce(originalCsp, nonce));
  headers.set("Cache-Control", "private, no-store");
  headers.set("X-CURIOID-CSP-Nonce-Mode", "per-response");
  for (const name of [
    "Content-Length", "Content-Encoding", "ETag", "Last-Modified",
    "Content-MD5", "Content-Range", "Accept-Ranges",
  ]) headers.delete(name);

  // First-party scripts retain their exact SHA-256 allowlist. Only the
  // response header and existing page-level meta policies receive the nonce;
  // Cloudflare adds it to its own injected JSD script after this Worker.
  const withMetaNonces = addNonceToMetaPolicies(html, nonce);
  return new Response(withMetaNonces, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function applyOriginPolicyFallback(response, failureCode, request) {
  const headers = new Headers(response.headers);
  headers.set("X-CURIOID-Worker-Source-Fingerprint", WORKER_SOURCE_FINGERPRINT);
  headers.set("X-CURIOID-Edge-Policy", "origin-verified-fallback");
  headers.set("X-CURIOID-Edge-Policy-Mode", "origin-headers");
  headers.set("X-CURIOID-Edge-Failure", failureCode);
  const fallback = new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
  return applyBrowserDocumentNonce(fallback, request);
}

function edgeFailureCode(error) {
  const code = error && typeof error.code === "string" ? error.code : "";
  if (code) return code;
  const message = String(error && error.message || "");
  if (message.includes("Published production release marker returned HTTP")) return "release-marker-http";
  if (message.includes("Published production release marker has an unsupported")) return "release-marker-schema";
  if (message.includes("Published edge policy returned HTTP")) return "edge-policy-http";
  if (message.includes("Published edge policy has an unsupported")) return "edge-policy-schema";
  if (message.includes("Published policy has no global")) return "edge-policy-global-rule";
  if (message.includes("Published policy is missing security headers")) return "edge-policy-required-headers";
  if (message.includes("Published policy CSP")) return "edge-policy-csp";
  return "edge-request-failed";
}

function matchesPattern(pattern, pathname) {
  const parts = pattern.split("*");
  if (parts.length === 1) return pathname === pattern;
  let cursor = 0;
  for (let index = 0; index < parts.length; index++) {
    const part = parts[index];
    if (!part) continue;
    const found = pathname.indexOf(part, cursor);
    if (found < 0) return false;
    if (index === 0 && !pattern.startsWith("*") && found !== 0) return false;
    cursor = found + part.length;
  }
  return pattern.endsWith("*") || cursor === pathname.length;
}

function toStaticPolicyPath(pathname) {
  // The alias is deployed at host root, while the primary site lives below
  // /curioid/. Convert the incoming custom-domain path back to the exact
  // root-relative path used by the alias _headers and edge-security-policy.json.
  if (pathname === SITE_PREFIX || pathname === SITE_PREFIX + "/") return "/";
  if (pathname.startsWith(SITE_PREFIX + "/")) return pathname.slice(SITE_PREFIX.length);
  return pathname;
}

async function loadReleaseIdentity(requestUrl) {
  if (cachedReleaseIdentity && Date.now() < cachedReleaseExpires) return cachedReleaseIdentity;
  if (releasePromise) return releasePromise;
  const promise = (async () => {
    try {
      const releaseUrl = new URL(RELEASE_PATH, PRIMARY_SITE_ORIGIN);
    let response = null;
    let lastFetchError = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        response = await fetch(new Request(releaseUrl.toString(), { method:"GET", headers:{ Accept:"application/json" } }), {
          cf: { cacheTtl: 5, cacheEverything: true, cacheTtlByStatus: { "200-299": 5, "300-399": 0, "400-499": 0, "500-599": 0 } }
        });
        if (response.status !== 429 && response.status < 500) break;
        if (attempt < 1) { try { await response.body?.cancel(); } catch { } response = null; }
      } catch (cause) { lastFetchError = cause; response = null; }
      if (attempt < 1) await sleep(150);
    }
    if (!response) {
      const error = new Error("Production release marker fetch failed after retries.");
      error.code = "release-marker-fetch"; error.retryable = true;
      if (lastFetchError) error.cause = lastFetchError;
      throw error;
    }
    if (!response.ok) {
      const error = new Error("Published production release marker returned HTTP " + response.status);
      error.code = "release-marker-http"; error.retryable = response.status === 429 || response.status >= 500;
      throw error;
    }
    let release;
    try { release = await response.clone().json(); }
    catch (cause) {
      // A malformed cached body must not poison every request in this isolate.
      const recoveryUrl = new URL(releaseUrl);
      recoveryUrl.searchParams.set("curioid-release-recovery", "v1");
      try {
        const recoveryResponse = await fetch(new Request(recoveryUrl.toString(), { method:"GET", headers:{ Accept:"application/json", "Cache-Control":"no-cache" } }), {
          cf: { cacheTtl: 0, cacheEverything: true, cacheTtlByStatus: { "200-299": 0, "300-399": 0, "400-499": 0, "500-599": 0 } }
        });
        if (!recoveryResponse.ok) throw new Error("Recovery marker returned HTTP " + recoveryResponse.status);
        release = await recoveryResponse.json();
      } catch (recoveryCause) {
        const error = new Error("Production release marker JSON could not be parsed and the uncached recovery request failed.");
        error.code = "release-marker-json-parse";
        error.retryable = true;
        error.cause = recoveryCause || cause;
        throw error;
      }
    }
    if (!release || typeof release !== "object" || Array.isArray(release)) {
      const error = new Error("Production release marker is not a JSON object."); error.code = "release-marker-json-shape"; throw error;
    }
    if (release.site !== "CURIOID") { const error = new Error("Production release marker site field is invalid."); error.code = "release-marker-site"; throw error; }
    if (release.branch !== "main") { const error = new Error("Production release marker branch field is invalid."); error.code = "release-marker-branch"; throw error; }
    if (release.environment !== "production") { const error = new Error("Production release marker environment field is invalid."); error.code = "release-marker-environment"; throw error; }
    if (typeof release.version !== "string" || !release.version.trim()) { const error = new Error("Production release marker version field is invalid."); error.code = "release-marker-version"; throw error; }
    if (typeof release.commit !== "string" || !/^[a-f0-9]{40,64}$/i.test(release.commit)) { const error = new Error("Production release marker commit field is invalid."); error.code = "release-marker-commit"; throw error; }
    if (typeof release.edgePolicyFingerprint !== "string" || !/^[a-f0-9]{64}$/i.test(release.edgePolicyFingerprint)) {
      const error = new Error("Production release marker edge-policy fingerprint is missing or invalid.");
      error.code = "release-policy-fingerprint";
      throw error;
    }
    const identity = Object.freeze({revision:release.commit.toLowerCase(),fingerprint:release.edgePolicyFingerprint.toLowerCase()});
    cachedReleaseIdentity = identity;
    cachedReleaseExpires = Date.now() + 5_000;
    cachedReleaseStaleExpires = Date.now() + 300_000;
    return identity;
    } catch (error) {
      // A previously verified revision may be reused only for a short outage
      // window. The request handler still verifies that its cached policy is
      // bound to this exact identity, and may fall back to origin headers only
      // when the origin independently proves the strict security baseline.
      if (error?.retryable === true && cachedReleaseIdentity && Date.now() < cachedReleaseStaleExpires) {
        return Object.freeze({ ...cachedReleaseIdentity, stale: true, failureCode: edgeFailureCode(error) });
      }
      throw error;
    }
  })();
  releasePromise = promise;
  try { return await promise; }
  finally { if (releasePromise === promise) releasePromise = null; }
}

async function loadPolicy(requestUrl, knownIdentity) {
  const identity = knownIdentity || await loadReleaseIdentity(requestUrl);
  const revision = identity.revision;
  const fingerprint = identity.fingerprint;
  const policyKey = revision + ":" + fingerprint;
  if (cachedPolicy && cachedPolicyRevision === revision && cachedPolicyFingerprint === fingerprint && Date.now() < cachedPolicyExpires) return cachedPolicy;
  const existing = policyPromises.get(policyKey);
  if (existing) return existing;
  const promise = (async () => {
    // The full commit and exact final policy fingerprint form the immutable CDN key.
    const policyUrl = new URL(POLICY_PATH_PREFIX + revision + "-" + fingerprint + ".json", PRIMARY_SITE_ORIGIN);
    // Keep the immutable commit/fingerprint path and isolate the cache key
    // from any previously cached malformed response at the bare asset URL.
    policyUrl.searchParams.set("curioid-policy-fingerprint", fingerprint);
    let policyResponse = null;
    let lastFetchError = null;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        policyResponse = await fetch(new Request(policyUrl.toString(), { method:"GET", headers:{ Accept:"application/json" } }), {
          cf: { cacheTtl: 86_400, cacheEverything: true, cacheTtlByStatus: { "200-299": 86_400, "300-399": 0, "400-499": 0, "500-599": 0 } }
        });
        if (policyResponse.status !== 429 && policyResponse.status < 500) break;
        if (attempt < 2) { try { await policyResponse.body?.cancel(); } catch { } policyResponse = null; }
      } catch (cause) { lastFetchError = cause; policyResponse = null; }
      if (attempt < 2) await sleep(150);
    }
    if (!policyResponse) {
      const error = new Error("Published edge policy fetch failed after retries.");
      error.code = "edge-policy-fetch"; error.retryable = true;
      if (lastFetchError) error.cause = lastFetchError;
      throw error;
    }
    if (!policyResponse.ok) {
      const error = new Error("Published edge policy returned HTTP " + policyResponse.status);
      error.code = "edge-policy-http"; error.retryable = policyResponse.status === 429 || policyResponse.status >= 500;
      throw error;
    }
    let policy;
    try {
      policy = await policyResponse.clone().json();
    } catch (cause) {
      // Retry the same immutable object with a distinct cache key if its first
      // cached representation is malformed or truncated.
      const recoveryUrl = new URL(policyUrl);
      recoveryUrl.searchParams.set("curioid-policy-recovery", "v1");
      try {
        const recoveryResponse = await fetch(new Request(recoveryUrl.toString(), { method:"GET", headers:{ Accept:"application/json", "Cache-Control":"no-cache" } }), {
          cf: { cacheTtl: 86_400, cacheEverything: true, cacheTtlByStatus: { "200-299": 86_400, "300-399": 0, "400-499": 0, "500-599": 0 } }
        });
        if (!recoveryResponse.ok) throw new Error("Immutable policy recovery returned HTTP " + recoveryResponse.status);
        policy = await recoveryResponse.json();
      } catch (recoveryCause) {
        const error = new Error("Published edge policy JSON could not be parsed; the separate immutable cache-key recovery also failed.");
        error.code = "edge-policy-json-parse";
        error.retryable = true;
        error.cause = recoveryCause || cause;
        throw error;
      }
    }
    if (policy?.version !== 1 || !Array.isArray(policy.rules) || !policy.rules.length) {
      const error = new Error("Published edge policy has an unsupported schema.");
      error.code = "edge-policy-schema";
      throw error;
    }
    if (typeof policy.fingerprint !== "string" || policy.fingerprint.toLowerCase() !== fingerprint) {
      const error = new Error("Published edge policy fingerprint does not match the release marker.");
      error.code = "edge-policy-fingerprint";
      throw error;
    }
    const globalRule = policy.rules.find(rule => rule.pattern === "/*");
    if (!globalRule) throw new Error("Published policy has no global /* rule.");
    const missing = REQUIRED_HEADERS.filter(name => !globalRule.headers?.[name]);
    if (missing.length) throw new Error("Published policy is missing security headers: " + missing.join(", "));
    const csp = globalRule.headers["Content-Security-Policy"] || "";
    if (!csp.includes("default-src 'self'") || !csp.includes("base-uri 'self'") ||
        !csp.includes("object-src 'none'") || !csp.includes("frame-ancestors 'self'") ||
        /script-src(?:-elem)?[^;]*'unsafe-inline'/i.test(csp) ||
        /style-src-elem[^;]*'unsafe-inline'/i.test(csp)) {
      throw new Error("Published policy CSP is missing mandatory restrictions or contains unsafe-inline.");
    }
    cachedPolicy = policy;
    cachedPolicyRevision = revision;
    cachedPolicyFingerprint = fingerprint;
    cachedPolicyExpires = Date.now() + 300_000;
    cachedPolicyStaleExpires = Date.now() + 900_000;
    return policy;
  })();
  policyPromises.set(policyKey, promise);
  try { return await promise; }
  finally { policyPromises.delete(policyKey); }
}

async function applyPolicy(response, pathname, policy, revision, request, originalPathname = pathname) {
  const headers = new Headers(response.headers);
  headers.set("X-CURIOID-Worker-Source-Fingerprint", WORKER_SOURCE_FINGERPRINT);
  headers.delete("X-CURIOID-Edge-Failure");
  for (const rule of policy.rules) {
    // The static Pages origin is mounted at /, but the custom hostname is
    // mounted at /curioid/. Apply both path views so prefix-specific headers
    // (notably Speculation-Rules and scoped cache/CSP rules) are not skipped.
    if (!matchesPattern(rule.pattern, pathname) &&
        !matchesPattern(rule.pattern, originalPathname)) continue;
    for (const name of rule.removals || []) headers.delete(name);
    for (const [name, value] of Object.entries(rule.headers || {})) headers.set(name, value);
  }

  // CURIOID_EDGE_COMPRESSION_POLICY_V1: Cloudflare compresses eligible text responses unless no-transform is present.
  const cacheControl = headers.get("Cache-Control");
  if (cacheControl) {
    const directives = cacheControl.split(",").map(value => value.trim()).filter(value => value && !/^no-transform$/i.test(value));
    if (directives.length) headers.set("Cache-Control", directives.join(", "));
    else headers.delete("Cache-Control");
  }
  headers.set("X-CURIOID-Edge-Policy", "v1");
  headers.set("X-CURIOID-Edge-Policy-Revision", revision);
  headers.set("X-CURIOID-Edge-Policy-Fingerprint", String(policy.fingerprint || ""));
  headers.set("X-CURIOID-Edge-Policy-Mode", "release-policy");
  const applied = new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
  return applyBrowserDocumentNonce(applied, request);
}

export default {
  async fetch(request) {
    const incoming = new URL(request.url);
    const inScope = incoming.pathname === SITE_PREFIX || incoming.pathname.startsWith(SITE_PREFIX + "/");
    if (!inScope) return fetch(request);
    if (incoming.protocol !== "https:") {
      incoming.protocol = "https:";
      return Response.redirect(incoming.toString(), 308);
    }

    let originResponse = null;
    let policyIdentity = null;
    let failureStage = "origin-fetch";
    try {
      // For a Worker Route, fetch(request) reaches the configured origin server
      // directly. It does not recursively invoke this same-zone Route Worker.
      try {
        originResponse = await fetch(request);
      } catch {
        const error = new Error("Origin fetch failed.");
        error.code = "origin-fetch";
        throw error;
      }
      failureStage = "release-marker";
      policyIdentity = await loadReleaseIdentity(request.url);
      if (policyIdentity.stale === true) {
        // Never apply an older release CSP to a potentially newer document. If
        // the origin independently serves the complete strict policy, preserve
        // availability using those exact headers and visibly mark the fallback.
        if (hasStrictOriginPolicy(originResponse)) {
          return await applyOriginPolicyFallback(originResponse, policyIdentity.failureCode || "release-marker-unavailable", request);
        }
        const error = new Error("Release marker is temporarily unavailable and the origin response does not independently prove the strict policy.");
        error.code = "release-marker-stale-origin-unverified";
        throw error;
      }
      let policy;
      failureStage = "edge-policy-fetch";
      try {
        policy = await loadPolicy(request.url, policyIdentity);
      } catch (error) {
        // A stale policy is reusable only when the freshly validated release
        // marker names the exact same commit as the cached policy. Never apply
        // an older release policy after a newer marker has been observed.
        if (
          error?.retryable === true &&
          cachedPolicy &&
          cachedPolicyRevision === policyIdentity.revision &&
          cachedPolicyFingerprint === policyIdentity.fingerprint &&
          Date.now() < cachedPolicyStaleExpires
        ) {
          failureStage = "verified-stale-policy-apply";
          const staleResponse = await applyPolicy(originResponse, toStaticPolicyPath(incoming.pathname), cachedPolicy, policyIdentity.revision, request, incoming.pathname);
          const headers = new Headers(staleResponse.headers);
          headers.set("X-CURIOID-Edge-Policy-Mode", "verified-stale-policy");
          headers.set("X-CURIOID-Edge-Failure", policyIdentity.stale ? (policyIdentity.failureCode || edgeFailureCode(error)) : edgeFailureCode(error));
          return new Response(staleResponse.body, {
            status: staleResponse.status,
            statusText: staleResponse.statusText,
            headers,
          });
        }
        throw error;
      }
      failureStage = "policy-apply";
      const appliedResponse = await applyPolicy(originResponse, toStaticPolicyPath(incoming.pathname), policy, policyIdentity.revision, request, incoming.pathname);
      if (policyIdentity.stale === true) {
        const headers = new Headers(appliedResponse.headers);
        headers.set("X-CURIOID-Edge-Policy-Mode", "verified-stale-policy");
        headers.set("X-CURIOID-Edge-Failure", policyIdentity.failureCode || "release-marker-unavailable");
        return new Response(appliedResponse.body, { status:appliedResponse.status, statusText:appliedResponse.statusText, headers });
      }
      return appliedResponse;
    } catch (error) {
      const reportedCode = edgeFailureCode(error);
      const failureCode = reportedCode === "edge-request-failed" ? "edge-" + failureStage : reportedCode;
      const cause = error && error.cause;
      console.error("CURIOID_EDGE_FAILURE", JSON.stringify({
        stage: failureStage,
        failureCode,
        errorName: String(error && error.name || "Error").slice(0, 100),
        errorMessage: String(error && error.message || error || "Unknown error").slice(0, 500),
        causeName: String(cause && cause.name || "").slice(0, 100),
        causeMessage: String(cause && cause.message || "").slice(0, 500),
        path: incoming.pathname,
        method: request.method,
        ray: request.headers.get("cf-ray") || "",
        originStatus: originResponse ? originResponse.status : null,
        originContentType: originResponse ? originResponse.headers.get("content-type") || "" : "",
        releaseRevision: policyIdentity && policyIdentity.revision || cachedReleaseIdentity && cachedReleaseIdentity.revision || ""
      }));
      // The Pages origin also serves the release's _headers policy. If the
      // metadata subrequest is temporarily unavailable, keep the site online
      // only when this exact origin response already carries every required
      // header and independently passes the strict CSP baseline. If it does
      // not, preserve the original fail-closed behavior.
      if (hasStrictOriginPolicy(originResponse)) {
        return await applyOriginPolicyFallback(originResponse, failureCode, request);
      }
      return new Response("CURIOID edge security policy unavailable. The request was not served without the required policy. Code: " + failureCode, {
        status: 503,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-store",
          "Retry-After": "10",
          "X-CURIOID-Edge-Policy": "unavailable",
          "X-CURIOID-Edge-Policy-Mode": "unavailable",
          "X-CURIOID-Edge-Failure": failureCode,
          "X-CURIOID-Edge-Failure-Stage": failureStage,
          "X-CURIOID-Edge-Worker-Error": String(error && error.name || "Error").slice(0, 100),
          "X-CURIOID-Worker-Source-Fingerprint": WORKER_SOURCE_FINGERPRINT,
        },
      });
    }
  },
};
