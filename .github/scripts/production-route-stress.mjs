import fs from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { persistCurioidOriginRateLimit } from './curioid-audit-user-agent.mjs';

const origin = new URL('https://stelioswinters.github.io/');
const reportDir = 'production-route-stress-report';
await fs.mkdir(reportDir, { recursive: true });
const report = {
  site: origin.href,
  testedAt: new Date().toISOString(),
  method: 'GET only; no writes, no cache-busting query strings, no destructive payloads',
  rounds: 3,
  maxConcurrency: 3,
  expectedRoutes: 59,
  routes: [],
  counts: { requested: 0, passed: 0, failed: 0 },
  statusCounts: {},
  percentilesMs: {},
  errors: []
};

let sharedOriginRateLimit = null;

const timedFetch = async (url) => {
  const started = performance.now();
  const response = await fetch(url, {
    method: 'GET',
    redirect: 'follow',
    headers: {
      'Accept': 'text/html,application/xhtml+xml',
      'User-Agent': 'CURIOID-Production-Route-Stress/1.1 (+https://stelioswinters.github.io/)'
    },
    signal: AbortSignal.timeout(15000)
  });
  const headersAt = performance.now();
  if (response.status === 429) {
    sharedOriginRateLimit = {
      status: 429,
      url,
      retryAfter: response.headers.get('retry-after'),
      cfRay: response.headers.get('cf-ray'),
      cfErrorType: response.headers.get('cf-error-type'),
      cfErrorOrigin: response.headers.get('cf-error-origin'),
    };
    persistCurioidOriginRateLimit(sharedOriginRateLimit, 'Production route stress');
    return {
      status: response.status,
      ttfbMs: Number((headersAt - started).toFixed(1)),
      totalMs: Number((headersAt - started).toFixed(1)),
      bytes: 0,
      contentType: response.headers.get('content-type') || '',
      finalUrl: response.url,
      sameOrigin: new URL(response.url).origin === origin.origin,
    };
  }
  const bytes = await response.arrayBuffer();
  const finished = performance.now();
  const finalUrl = new URL(response.url);
  const contentType = response.headers.get('content-type') || '';
  return {
    status: response.status,
    ttfbMs: Number((headersAt - started).toFixed(1)),
    totalMs: Number((finished - started).toFixed(1)),
    bytes: bytes.byteLength,
    contentType,
    finalUrl: finalUrl.href,
    sameOrigin: finalUrl.origin === origin.origin
  };
};

const manifestResponse = await fetch(new URL('/app-thumbnails/manifest.json', origin), {
  method: 'GET',
  headers: {
    'Accept': 'application/json',
    'User-Agent': 'CURIOID-Production-Route-Stress/1.1 (+https://stelioswinters.github.io/)',
  },
  signal: AbortSignal.timeout(15000)
});
if (!manifestResponse.ok) {
  throw new Error('Production app manifest returned HTTP ' + manifestResponse.status);
}
const manifest = await manifestResponse.json();
if (!Array.isArray(manifest) || manifest.length !== report.expectedRoutes) {
  throw new Error('Expected exactly ' + report.expectedRoutes + ' live app routes; received ' +
    (Array.isArray(manifest) ? manifest.length : 'non-array manifest') + '.');
}
const routes = manifest.map((app) => {
  if (!app || typeof app.id !== 'string' || typeof app.route !== 'string') {
    throw new Error('App manifest contains a malformed route record.');
  }
  const url = new URL(app.route, origin);
  if (url.origin !== origin.origin || url.username || url.password) {
    throw new Error('Refusing to stress a route outside the canonical Pages origin: ' + app.id);
  }
  return { id: app.id, route: url.href };
});
if (new Set(routes.map(route => route.id)).size !== report.expectedRoutes ||
    new Set(routes.map(route => route.route)).size !== report.expectedRoutes) {
  throw new Error('App manifest contains duplicate IDs or route URLs.');
}

const samples = [];
for (let round = 1; round <= report.rounds; round += 1) {
  let cursor = 0;
  const workers = Array.from({ length: report.maxConcurrency }, async () => {
    while (cursor < routes.length && !sharedOriginRateLimit) {
      const index = cursor++;
      const route = routes[index];
      report.counts.requested += 1;
      try {
        const result = await timedFetch(route.route);
        const ok = result.status === 200 && result.sameOrigin &&
          result.bytes > 500 && /text\/html/i.test(result.contentType);
        const sample = { round, id: route.id, route: new URL(route.route).pathname,
          ...result, ok };
        samples.push(sample);
        report.statusCounts[result.status] = (report.statusCounts[result.status] || 0) + 1;
        if (ok) report.counts.passed += 1;
        else {
          report.counts.failed += 1;
          report.errors.push({ round, id: route.id, reason: 'Unexpected HTTP/content/origin/body result', evidence: sample });
        }
      } catch (error) {
        report.counts.failed += 1;
        const item = { round, id: route.id, route: new URL(route.route).pathname,
          error: String(error?.message || error).slice(0, 500) };
        report.errors.push(item);
        samples.push({ ...item, ok: false });
      }
    }
  });
  await Promise.all(workers);
  if (sharedOriginRateLimit) break;
  if (round < report.rounds) await new Promise(resolve => setTimeout(resolve, 1000));
}

const percentile = (values, p) => {
  if (!values.length) return null;
  const sorted = [...values].sort((a,b) => a-b);
  return Number(sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * p) - 1)].toFixed(1));
};
const valid = samples.filter(sample => sample.ok);
report.percentilesMs = {
  ttfbP50: percentile(valid.map(sample => sample.ttfbMs), .50),
  ttfbP95: percentile(valid.map(sample => sample.ttfbMs), .95),
  totalP50: percentile(valid.map(sample => sample.totalMs), .50),
  totalP95: percentile(valid.map(sample => sample.totalMs), .95),
  maxTotal: valid.length ? Math.max(...valid.map(sample => sample.totalMs)) : null
};
report.maxBodyBytes = valid.length ? Math.max(...valid.map(sample => sample.bytes)) : null;
report.routeCount = routes.length;
report.sharedOriginRateLimit = sharedOriginRateLimit;
report.samples = samples;

const summary = [
  '# CURIOID bounded production route stress probe',
  '',
  '- Target: **' + origin.href + '**',
  '- Requests: **' + report.counts.requested + ' GETs** across **' + report.rounds +
    ' rounds** of all **' + routes.length + ' apps**',
  '- Maximum concurrency: **' + report.maxConcurrency + '**',
  '- Shared rate-limit breaker: **' + (sharedOriginRateLimit ? 'TRIPPED; stopped remaining requests' : 'not tripped') + '**',
  '- Passed: **' + report.counts.passed + '**; failed: **' + report.counts.failed + '**',
  '- HTTP status counts: **' + JSON.stringify(report.statusCounts) + '**',
  '- TTFB: **p50 ' + report.percentilesMs.ttfbP50 + ' ms / p95 ' + report.percentilesMs.ttfbP95 + ' ms**',
  '- Full response: **p50 ' + report.percentilesMs.totalP50 + ' ms / p95 ' +
    report.percentilesMs.totalP95 + ' ms / max ' + report.percentilesMs.maxTotal + ' ms**',
  '- Maximum HTML body: **' + report.maxBodyBytes + ' bytes**',
  '- Scope: **read-only**, canonical-origin only; no form submissions, uploads, state changes or exploit payloads.'
];
await fs.writeFile(reportDir + '/report.json', JSON.stringify(report, null, 2));
await fs.writeFile(reportDir + '/summary.md', summary.join('\n') + '\n');
if (process.env.GITHUB_STEP_SUMMARY) {
  await fs.appendFile(process.env.GITHUB_STEP_SUMMARY, summary.join('\n') + '\n');
}
console.log(summary.join('\n'));
if (report.counts.failed) process.exitCode = 1;
