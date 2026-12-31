const SITE_PREFIX = "/curioid";
const CANONICAL_SITE_ORIGIN = "https://curioid.pages.dev";
const MIGRATION_RELEASE = "0.3.686";
const WORKER_SOURCE_FINGERPRINT = "c53412814d734374617180e5ea1e53a83a991d9de6928235db7426a050a53cde";

const LEGACY_MIGRATION_WORKER = String.raw\`/* CURIOID_LEGACY_ORIGIN_WORKER_MIGRATION_V1 */
const LEGACY_SCOPE = "/curioid/";
const CANONICAL_ORIGIN = "https://curioid.pages.dev";
const RETIRED_CACHE_PREFIXES = [
  "curioid-v2-runtime-shell-",
  "curioid-shell-v1.",
  "curioid-shell:%2Fcurioid%2F:"
];

self.addEventListener("install", event => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter(name => RETIRED_CACHE_PREFIXES.some(prefix => name.startsWith(prefix)))
      .map(name => caches.delete(name)));
    await self.clients.claim();
    await self.registration.unregister();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || request.mode !== "navigate") return;
  const incoming = new URL(request.url);
  if (incoming.pathname !== LEGACY_SCOPE.slice(0, -1) &&
      !incoming.pathname.startsWith(LEGACY_SCOPE)) return;

  const pathname = incoming.pathname === LEGACY_SCOPE.slice(0, -1)
    ? "/"
    : incoming.pathname.slice(LEGACY_SCOPE.length - 1) || "/";
  const target = new URL(CANONICAL_ORIGIN);
  target.pathname = pathname;
  target.search = incoming.search;
  event.respondWith(Promise.resolve(Response.redirect(target.href, 308)));
});
\`;

function isLegacyPath(pathname) {
  return pathname === SITE_PREFIX || pathname.startsWith(SITE_PREFIX + "/");
}

function isLegacyServiceWorkerPath(pathname) {
  const relative = pathname.slice(SITE_PREFIX.length).replace(/^\/+/, "");
  return /^(?:service-worker(?:-[^/]+)?|sw(?:-[^/]+)?)\.js$/i.test(relative);
}

function canonicalUrlFor(incoming) {
  const target = new URL(CANONICAL_SITE_ORIGIN);
  target.pathname = incoming.pathname === SITE_PREFIX
    ? "/"
    : incoming.pathname.slice(SITE_PREFIX.length) || "/";
  target.search = incoming.search;
  return target;
}

function migrationWorkerResponse() {
  return new Response(LEGACY_MIGRATION_WORKER, {
    status: 200,
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      "Service-Worker-Allowed": SITE_PREFIX + "/",
      "X-Content-Type-Options": "nosniff",
      "X-CURIOID-Worker-Source-Fingerprint": WORKER_SOURCE_FINGERPRINT,
      "X-CURIOID-Migration-Release": MIGRATION_RELEASE
    }
  });
}

function withMigrationHeaders(response) {
  const headers = new Headers(response.headers);
  headers.set("X-CURIOID-Worker-Source-Fingerprint", WORKER_SOURCE_FINGERPRINT);
  headers.set("X-CURIOID-Migration-Release", MIGRATION_RELEASE);
  headers.set("X-CURIOID-Canonical-Site", CANONICAL_SITE_ORIGIN);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

export default {
  async fetch(request) {
    const incoming = new URL(request.url);
    if (!isLegacyPath(incoming.pathname)) return fetch(request);

    if (incoming.protocol !== "https:") {
      incoming.protocol = "https:";
      return Response.redirect(incoming.href, 308);
    }

    if (isLegacyServiceWorkerPath(incoming.pathname)) {
      return migrationWorkerResponse();
    }

    const target = canonicalUrlFor(incoming);
    const isNavigation = request.mode === "navigate" ||
      request.destination === "document" ||
      request.headers.get("sec-fetch-mode") === "navigate";

    if (isNavigation) {
      return Response.redirect(target.href, 308);
    }

    try {
      const upstreamRequest = new Request(target.href, request);
      const upstream = await fetch(upstreamRequest);
      return withMigrationHeaders(upstream);
    } catch {
      if (request.method === "GET" || request.method === "HEAD") {
        return Response.redirect(target.href, 308);
      }
      return new Response("CURIOID has moved to https://curioid.pages.dev/.", {
        status: 503,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-store",
          "Retry-After": "30",
          "X-CURIOID-Canonical-Site": CANONICAL_SITE_ORIGIN
        }
      });
    }
  }
};
