const SITE_PREFIX = "/curioid";
const POLICY_PATH = "/curioid/edge-security-policy.json";
const RELEASE_PATH = "/curioid/curioid-release.json";
const REQUIRED_HEADERS = [
  "Strict-Transport-Security",
  "X-Content-Type-Options",
  "X-Frame-Options",
  "Referrer-Policy",
  "Permissions-Policy",
  "Content-Security-Policy",
];

// The release marker is checked once per isolate per second. Its commit SHA
// becomes the immutable policy URL cache key, so a new Pages/GitHub release
// automatically selects its own exact CSP policy without another Worker upload.
let cachedReleaseRevision = null;
let cachedReleaseExpires = 0;
let releasePromise = null;
let cachedPolicy = null;
let cachedPolicyRevision = null;
let cachedPolicyExpires = 0;
const policyPromises = new Map();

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

async function loadReleaseRevision(requestUrl) {
  if (cachedReleaseRevision && Date.now() < cachedReleaseExpires) {
    return cachedReleaseRevision;
  }
  if (releasePromise) return releasePromise;

  const promise = (async () => {
    const releaseUrl = new URL(RELEASE_PATH, requestUrl);
    // Use a short-lived URL cache key rather than cf.cacheTtl=0. The latter is
    // not required here and can be rejected by some edge cache configurations.
    // The marker is revalidated at most once per second per isolate.
    releaseUrl.searchParams.set("edgeRevisionProbe", String(Math.floor(Date.now() / 1_000)));
    const response = await fetch(new Request(releaseUrl.toString(), {
      method: "GET",
      headers: {
        "Cache-Control": "no-cache",
        "Pragma": "no-cache",
      },
    }));

    if (!response.ok) {
      throw new Error("Published production release marker returned HTTP " + response.status);
    }
    const release = await response.json();
    if (
      release?.site !== "CURIOID" ||
      release?.branch !== "main" ||
      release?.environment !== "production" ||
      typeof release?.version !== "string" ||
      typeof release?.commit !== "string" ||
      !/^[a-f0-9]{40}$/i.test(release.commit)
    ) {
      throw new Error("Published production release marker has an unsupported schema or revision.");
    }

    cachedReleaseRevision = release.commit.toLowerCase();
    cachedReleaseExpires = Date.now() + 1_000;
    return cachedReleaseRevision;
  })();

  releasePromise = promise;
  try {
    return await promise;
  } finally {
    if (releasePromise === promise) releasePromise = null;
  }
}

async function loadPolicy(requestUrl) {
  const revision = await loadReleaseRevision(requestUrl);
  if (
    cachedPolicy &&
    cachedPolicyRevision === revision &&
    Date.now() < cachedPolicyExpires
  ) {
    return cachedPolicy;
  }

  const existing = policyPromises.get(revision);
  if (existing) return existing;

  const promise = (async () => {
    const policyUrl = new URL(POLICY_PATH, requestUrl);
    policyUrl.searchParams.set("revision", revision);
    const policyResponse = await fetch(new Request(policyUrl.toString(), {
      method: "GET",
      headers: {
        "Cache-Control": "no-cache",
        "Pragma": "no-cache",
      },
    }), { cf: { cacheTtl: 300, cacheEverything: true } });

    if (!policyResponse.ok) {
      throw new Error("Published edge policy returned HTTP " + policyResponse.status);
    }
    const policy = await policyResponse.json();
    if (policy?.version !== 1 || !Array.isArray(policy.rules) || !policy.rules.length) {
      throw new Error("Published edge policy has an unsupported schema.");
    }
    const globalRule = policy.rules.find(rule => rule.pattern === "/*");
    if (!globalRule) throw new Error("Published policy has no global /* rule.");
    const missing = REQUIRED_HEADERS.filter(name => !globalRule.headers?.[name]);
    if (missing.length) {
      throw new Error("Published policy is missing security headers: " + missing.join(", "));
    }
    const csp = globalRule.headers["Content-Security-Policy"] || "";
    if (
      !csp.includes("default-src 'self'") ||
      !csp.includes("base-uri 'self'") ||
      !csp.includes("object-src 'none'") ||
      !csp.includes("frame-ancestors 'self'") ||
      /script-src(?:-elem)?[^;]*'unsafe-inline'/i.test(csp) ||
      /style-src-elem[^;]*'unsafe-inline'/i.test(csp)
    ) {
      throw new Error("Published policy CSP is missing mandatory restrictions or contains unsafe-inline.");
    }

    cachedPolicy = policy;
    cachedPolicyRevision = revision;
    cachedPolicyExpires = Date.now() + 60_000;
    return policy;
  })();

  policyPromises.set(revision, promise);
  try {
    return await promise;
  } finally {
    policyPromises.delete(revision);
  }
}

function applyPolicy(response, pathname, policy) {
  const headers = new Headers(response.headers);
  for (const rule of policy.rules) {
    if (!matchesPattern(rule.pattern, pathname)) continue;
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
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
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

    try {
      // For a Worker Route, fetch(request) reaches the configured origin server
      // directly. It does not recursively invoke this same-zone Route Worker.
      const [originResponse, policy] = await Promise.all([
        fetch(request),
        loadPolicy(request.url),
      ]);
      return applyPolicy(originResponse, incoming.pathname, policy);
    } catch (error) {
      return new Response("CURIOID edge security policy unavailable. The request was not served without the required policy.", {
        status: 503,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-store",
          "Retry-After": "10",
          "X-CURIOID-Edge-Policy": "unavailable",
        },
      });
    }
  },
};
