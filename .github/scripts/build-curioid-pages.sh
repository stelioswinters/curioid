#!/usr/bin/env bash
set -Eeuo pipefail

ROOT="$(pwd)"
SOURCE_ARCHIVE="$ROOT/CURIOID.zip"
SITE_ROOT="$ROOT/website/v2"

command -v node >/dev/null 2>&1 || { echo "Node.js is required." >&2; exit 1; }
node -e 'const [major, minor, patch] = process.versions.node.split(".").map(Number); if (major < 22 || (major === 22 && (minor < 23 || (minor === 23 && patch < 5)))) throw new Error("CURIOID requires Node.js >=22.23.5; found " + process.versions.node);'
test -f "$SOURCE_ARCHIVE" || { echo "CURIOID.zip is missing." >&2; exit 1; }
unzip -tq "$SOURCE_ARCHIVE"
rm -rf "$ROOT/website"
mkdir -p "$ROOT/website"
unzip -q "$SOURCE_ARCHIVE" -d "$ROOT/website"

for required in \
  "$SITE_ROOT/package.json" \
  "$SITE_ROOT/package-lock.json" \
  "$SITE_ROOT/astro.config.mjs" \
  "$SITE_ROOT/src/pages/index.astro" \
  "$SITE_ROOT/src/pages/apps/stillwater/index.astro" \
  "$SITE_ROOT/public/games/stillwater.html"; do
  test -f "$required" || { echo "Required CURIOID source is missing: $required" >&2; exit 1; }
done

node --check .github/scripts/fix-shared-text-flow.mjs
node .github/scripts/fix-shared-text-flow.mjs "$ROOT/website"
node --check .github/scripts/prepare-curioid-build.mjs
node .github/scripts/prepare-curioid-build.mjs "$SITE_ROOT"
node --check .github/scripts/apply-live-polish.mjs
node .github/scripts/apply-live-polish.mjs "$SITE_ROOT"
node --check .github/scripts/apply-site-control-panel-overlay.mjs
node .github/scripts/apply-site-control-panel-overlay.mjs "$SITE_ROOT"
node --check .github/scripts/enhance-health-check.mjs
node .github/scripts/enhance-health-check.mjs "$SITE_ROOT"

node --check "$ROOT/.github/scripts/clean-human-copy.mjs"
node "$ROOT/.github/scripts/clean-human-copy.mjs" "$ROOT"
node --check "$ROOT/.github/scripts/audit-source-syntax.mjs"
node "$ROOT/.github/scripts/audit-source-syntax.mjs" "$ROOT"

cd "$SITE_ROOT"

run_logged() {
  local label="$1"
  shift
  local output
  local status
  output="$(mktemp)"
  echo "=== START: $label ==="
  set +e
  "$@" >"$output" 2>&1
  status=$?
  set -e
  if [[ "$status" -eq 0 ]]; then
    echo "=== PASS: $label ==="
    tail -n 8 "$output" || true
  else
    echo "=== FAIL: $label (exit $status) ==="
    tail -n 180 "$output" || true
  fi
  rm -f "$output"
  return "$status"
}

run_logged "Install dependencies" npm install --save-dev @types/node@^22
run_logged "Dependency security audit" npm audit --audit-level=low
run_logged "Astro production build" npm run build
run_logged "Install Playwright Chromium" npx playwright install chromium
run_logged "Capture app thumbnails" node ../../.github/scripts/capture-app-thumbnails.mjs
run_logged "Refine homepage output" node ../../.github/scripts/refine-homepage-output.mjs dist
run_logged "Export initial edge security policy" node ../../.github/scripts/export-edge-security-policy.mjs dist
run_logged "Fix canonical routes" node ../../.github/scripts/fix-curioid-canonical.mjs dist
run_logged "Astro type and accessibility checks" npx astro check
run_logged "Verify release integrity" node ../../.github/scripts/verify-curioid-release.mjs .
run_logged "Fix Doors98 chunk base" node ../../.github/scripts/fix-doors98-build-chunk-base.mjs dist
run_logged "Fix standalone app entry runtime" node ../../.github/scripts/fix-app-entry-runtime.mjs dist

for file in \
  dist/index.html \
  dist/_headers \
  dist/edge-security-policy.json \
  dist/service-worker-current.js \
  dist/manifest.webmanifest \
  dist/homepage-refinement.js \
  dist/homepage-refinement.css \
  dist/app-thumbnails/manifest.json \
  dist/apps/stillwater/index.html \
  dist/games/stillwater.html \
  dist/apps/doors98/index.html \
  dist/apps/duo/index.html \
  dist/workbench/index.html; do
  test -s "$file" || { echo "Missing or empty production output: $file" >&2; exit 1; }
done

cp node_modules/axe-core/axe.min.js dist/axe.min.js

# The source archive deliberately keeps /curioid as the primary site's base.
# Publish a Pages-specific root URL tree without changing the source or primary site.
node --check ../../.github/scripts/rewrite-curioid-pages-root.mjs
run_logged "Rewrite Pages URLs to hostname root and refresh CSP/SRI" node ../../.github/scripts/rewrite-curioid-pages-root.mjs dist
run_logged "Re-export Pages edge security policy" node ../../.github/scripts/export-edge-security-policy.mjs dist

node --check ../../.github/fast-patch/enhance-performance-diagnostics.mjs
run_logged "Enhance compiled performance and image diagnostics" node ../../.github/fast-patch/enhance-performance-diagnostics.mjs dist
node --check ../../.github/scripts/apply-interaction-fixes.mjs
node --check ../../.github/scripts/assets/interaction-dismissals.js
run_logged "Apply Basic/Expert and site-wide dismissal fixes" node ../../.github/scripts/apply-interaction-fixes.mjs dist
node --check dist/interaction-dismissals.js

# Apply retained static overrides after all output transforms, then validate their
# Health Check SRI/cache pins and the offline shell before browser acceptance.
node --check "$ROOT/.github/scripts/apply-live-overrides.mjs"
if [[ -d "$ROOT/.github/live-overrides" ]] && find "$ROOT/.github/live-overrides" -type f ! -name README.md -print -quit | grep -q .; then
  run_logged "Apply retained static live overrides" node "$ROOT/.github/scripts/apply-live-overrides.mjs" dist "$ROOT/.github/live-overrides"
else
  echo "No retained static live overrides to apply."
fi
# Materialize the audited QOL source helpers from compressed, reviewable source assets.
node <<'NODE'
const fs = require('node:fs');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');
const scripts = path.resolve('../../.github/scripts');
function inflate(target, parts, optional = false) {
  const encoded = parts.map(name => fs.readFileSync(path.join(scripts, name), 'utf8').trim()).join('');
  // Some source assets were split into independently padded Base64 chunks.
  // Decode each chunk separately, then test every small chunk ordering against
  // the gzip CRC so a misplaced segment cannot silently produce source code.
  const encodedSegments = [];
  let segmentStart = 0;
  for (let index = 0; index < encoded.length; index += 1) {
    if (encoded[index] !== '=') continue;
    let segmentEnd = index + 1;
    if (encoded[segmentEnd] === '=') segmentEnd += 1;
    const segment = encoded.slice(segmentStart, segmentEnd);
    if (segment.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(segment)) {
      throw new Error('Invalid padded Base64 segment in compressed CURIOID helper: ' + target);
    }
    encodedSegments.push(segment);
    segmentStart = segmentEnd;
    index = segmentEnd - 1;
  }
  if (segmentStart < encoded.length) {
    const tail = encoded.slice(segmentStart);
    if (tail.length % 4 !== 0 || !/^[A-Za-z0-9+/]+$/.test(tail)) {
      throw new Error('Invalid trailing Base64 segment in compressed CURIOID helper: ' + target);
    }
    encodedSegments.push(tail);
  }
  const decodedSegments = encodedSegments.map(segment => Buffer.from(segment, 'base64'));
  if (!decodedSegments.length) throw new Error('No Base64 data found for compressed CURIOID helper: ' + target);
  const candidates = [];
  function permute(remaining, selected) {
    if (!remaining.length) { candidates.push(selected); return; }
    for (let index = 0; index < remaining.length; index += 1) {
      permute(remaining.filter((_, position) => position !== index), [...selected, remaining[index]]);
    }
  }
  if (decodedSegments.length <= 6) permute(decodedSegments, []);
  else candidates.push(decodedSegments);
  let source = null;
  let successfulOrder = null;
  const errors = [];
  for (const candidate of candidates) {
    try {
      source = gunzipSync(Buffer.concat(candidate));
      successfulOrder = candidate.map(segment => decodedSegments.indexOf(segment) + 1);
      break;
    } catch (error) {
      errors.push(error.message);
    }
  }
  if (!source?.length) {
    const reason = 'Gzip integrity check failed for ' + target + ' after ' + candidates.length + ' chunk order(s): ' + (errors.at(-1) || 'unknown error');
    if (optional) {
      console.warn('Optional CURIOID helper skipped: ' + reason);
      return false;
    }
    throw new Error(reason);
  }
  const sourceText = source.toString('utf8');
  if (!sourceText.startsWith('#!/usr/bin/env node')) throw new Error('Decoded CURIOID helper has an invalid source header: ' + target);
  fs.writeFileSync(path.join(scripts, target), source);
  console.log('Materialized ' + target + ' (' + source.length + ' bytes; chunk order ' + successfulOrder.join(',') + ').');
  return true;
}
const outsiderQolReady = inflate('apply-outsider-qol.mjs', [
  'apply-outsider-qol.mjs.gz.b64.part1',
  'apply-outsider-qol.mjs.gz.b64.part2',
  'apply-outsider-qol.mjs.gz.b64.part3',
], true);
inflate('patch-stratum-v-audio.mjs', ['patch-stratum-v-audio.mjs.gz.b64']);
inflate('refresh-homepage-asset-versions.mjs', ['refresh-homepage-asset-versions.mjs.gz.b64']);
NODE
if [[ "$outsiderQolReady" == "true" ]] && [[ -s ../../.github/scripts/apply-outsider-qol.mjs ]]; then
  node --check ../../.github/scripts/apply-outsider-qol.mjs
  run_logged "Apply ALL, LISTEN, STRATUM V and expanded Diagnostics improvements" node ../../.github/scripts/apply-outsider-qol.mjs dist
else
  echo "Skipped only the optional ALL, LISTEN, STRATUM V and expanded Diagnostics helper because its stored compressed source failed gzip integrity validation."
fi
node --check ../../.github/scripts/patch-stratum-v-audio.mjs
node --check ../../.github/scripts/refresh-homepage-asset-versions.mjs

node --check ../../.github/scripts/apply-live-qol.mjs
run_logged "Apply live performance, accessibility and diagnostics QoL pass" node ../../.github/scripts/apply-live-qol.mjs dist
node --check ../../.github/scripts/refresh-homepage-asset-versions.mjs
run_logged "Refresh final homepage asset content versions" node ../../.github/scripts/refresh-homepage-asset-versions.mjs dist

node --check "$ROOT/.github/scripts/apply-protected-output-copy-cleanup.mjs"
node "$ROOT/.github/scripts/apply-protected-output-copy-cleanup.mjs" "$SITE_ROOT"
node --check "$ROOT/.github/scripts/write-production-release-marker.mjs"
node "$ROOT/.github/scripts/write-production-release-marker.mjs" dist
node --check "$ROOT/.github/scripts/write-pages-security-middleware.mjs"
run_logged "Generate and test root Pages security middleware" node "$ROOT/.github/scripts/write-pages-security-middleware.mjs" dist "$ROOT/functions"
node --check "$ROOT/functions/_middleware.js"
run_logged "Final production output syntax and text audit" node ../../.github/scripts/audit-source-syntax.mjs dist
node --check dist/service-worker-current.js
run_logged "Verify final Pages asset and Health Check integrity" node ../../.github/scripts/verify-diagnostics-integrity.mjs dist
node -e 'const fs=require("node:fs"); const html=fs.readFileSync("dist/index.html","utf8"); if (!html.includes("/interaction-dismissals.js") || !html.includes("integrity=")) throw new Error("Homepage does not load the globally pinned interaction dismissal controller.");'
node -e 'const fs=require("node:fs"); const h=fs.readFileSync("dist/index.html","utf8"); if (!h.includes("CURIOID_LAZY_CONTROL_PANEL_LOADER_V1") || !h.includes("data-panel-sri=")) throw new Error("Homepage does not contain the SRI-pinned lazy Control Panel bootstrap."); const sw=fs.readFileSync("dist/service-worker-current.js","utf8"); if (!sw.includes("CURIOID_CACHE_FIRST_STATIC_V1")) throw new Error("The live static-cache strategy is missing.");'


for file in \
  dist/index.html \
  dist/_headers \
  dist/_redirects \
  dist/edge-security-policy.json \
  dist/service-worker-current.js \
  dist/manifest.webmanifest \
  dist/homepage-refinement.js \
  dist/homepage-refinement.css \
  dist/app-thumbnails/manifest.json \
  dist/apps/stillwater/index.html \
  dist/games/stillwater.html \
  dist/app-thumbnails/stillwater.webp \
  dist/apps/doors98/index.html \
  dist/apps/duo/index.html \
  dist/workbench/index.html \
  dist/interaction-dismissals.js \
  dist/curioid-release.json \
  dist/.well-known/curioid-release.json; do
  test -s "$file" || { echo "Missing or empty root-based Pages output: $file" >&2; exit 1; }
done
test -s "$ROOT/functions/_middleware.js" || { echo "Pages Functions middleware was not generated at the repository root." >&2; exit 1; }

node -e 'const fs=require("node:fs"); const rows=JSON.parse(fs.readFileSync("dist/app-thumbnails/manifest.json","utf8")); const app=rows.find(x=>x.id==="stillwater"); if (!app || !String(app.route||"").includes("apps/stillwater/")) throw new Error("Stillwater is missing or has an invalid root-based route."); console.log("Pages root output ready: " + rows.length + " app entries, including Stillwater.");'
node -e 'const fs=require("node:fs"); const h=fs.readFileSync("dist/index.html","utf8"); const body=h.split("https://stelioswinters.com/curioid/").join(""); if (!h.includes("CURIOID") || body.includes("/curioid/")) throw new Error("Homepage still contains nested /curioid URLs."); if (!h.includes("https://stelioswinters.com/curioid/")) throw new Error("Primary-site canonical URL was not preserved.");'
node -e 'const fs=require("node:fs"); const r=fs.readFileSync("dist/_redirects","utf8"); if (!r.includes("/curioid/* /:splat 301")) throw new Error("Legacy route redirects are missing.");'
node -e 'const fs=require("node:fs"); for (const file of ["dist/curioid-release.json","dist/.well-known/curioid-release.json"]) { const marker=JSON.parse(fs.readFileSync(file,"utf8")); const expected=process.env.CF_PAGES_COMMIT_SHA; if (!expected || marker.commit!==expected || marker.branch!=="main" || marker.environment!=="production") throw new Error("The published release marker does not identify this exact Cloudflare production commit: " + file); } console.log("Root and well-known release markers verified for " + process.env.CF_PAGES_COMMIT_SHA + ".");'

node --check ../../.github/scripts/static-preview-server.mjs
node ../../.github/scripts/static-preview-server.mjs dist 4321 / > /tmp/curioid-pages-preview.log 2>&1 &
preview_pid=$!
trap 'kill "$preview_pid" 2>/dev/null || true' EXIT
ready=0
for attempt in $(seq 1 45); do
  if curl --fail --silent http://127.0.0.1:4321/ >/dev/null && curl --fail --silent http://127.0.0.1:4321/apps/stillwater/ >/dev/null; then
    ready=1
    break
  fi
  sleep 1
done
if [[ "$ready" -ne 1 ]]; then
  cat /tmp/curioid-pages-preview.log
  echo "Root-based CURIOID Pages preview did not start or critical routes are missing." >&2
  exit 1
fi
run_logged "Browser acceptance" node ../../.github/scripts/browser-acceptance.mjs http://127.0.0.1:4321/
run_logged "Control Panel browser tests" node ../../.github/scripts/verify-site-control-panel-browser.mjs http://127.0.0.1:4321/
run_logged "Live app-entry audit" node ../../.github/scripts/live-app-entry-audit.mjs http://127.0.0.1:4321/
kill "$preview_pid" 2>/dev/null || true
wait "$preview_pid" 2>/dev/null || true
trap - EXIT

echo "CURIOID Pages verified at the hostname root. App routes are /apps/*, games are /games/*, and the previous /curioid/* path redirects to the root-based routes."
