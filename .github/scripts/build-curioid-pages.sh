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

cd "$SITE_ROOT"
npm install --save-dev @types/node@^22
npm audit --audit-level=low
npm run build
npx playwright install --with-deps chromium
node ../../.github/scripts/capture-app-thumbnails.mjs
node --check ../../.github/scripts/refine-homepage-output.mjs
node ../../.github/scripts/refine-homepage-output.mjs dist
node --check ../../.github/scripts/export-edge-security-policy.mjs
node ../../.github/scripts/export-edge-security-policy.mjs dist
node ../../.github/scripts/fix-curioid-canonical.mjs dist
npx astro check
node ../../.github/scripts/verify-curioid-release.mjs .
node ../../.github/scripts/fix-doors98-build-chunk-base.mjs dist
node ../../.github/scripts/fix-app-entry-runtime.mjs dist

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
node ../../.github/scripts/static-preview-server.mjs dist 4321 > /tmp/curioid-pages-preview.log 2>&1 &
preview_pid=$!
trap 'kill "$preview_pid" 2>/dev/null || true' EXIT
ready=0
for attempt in $(seq 1 45); do
  if curl --fail --silent http://127.0.0.1:4321/curioid/ >/dev/null; then
    ready=1
    break
  fi
  sleep 1
done
if [[ "$ready" -ne 1 ]]; then
  cat /tmp/curioid-pages-preview.log
  echo "CURIOID Pages preview did not start." >&2
  exit 1
fi
node ../../.github/scripts/browser-acceptance.mjs http://127.0.0.1:4321/curioid/
node ../../.github/scripts/verify-site-control-panel-browser.mjs http://127.0.0.1:4321/curioid/
node ../../.github/scripts/live-app-entry-audit.mjs http://127.0.0.1:4321/curioid/
kill "$preview_pid" 2>/dev/null || true
wait "$preview_pid" 2>/dev/null || true
trap - EXIT

# Keep the existing /curioid base intact so app links, thumbnails, service-worker
# scope and static asset URLs remain identical to the primary site.
SNAPSHOT="$(mktemp -d)"
cp -a dist/. "$SNAPSHOT/"
rm -rf dist
mkdir -p dist/curioid
cp -a "$SNAPSHOT"/. dist/curioid/
if [[ -f dist/curioid/_headers ]]; then
  mv dist/curioid/_headers dist/_headers
fi
if [[ -f dist/curioid/_redirects ]]; then
  mv dist/curioid/_redirects dist/_redirects
fi
if [[ -f dist/curioid/404.html ]]; then
  cp dist/curioid/404.html dist/404.html
fi
rm -rf "$SNAPSHOT"

cat > dist/index.html <<'HTML'
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex,follow">
  <link rel="canonical" href="https://stelioswinters.com/curioid/">
  <meta http-equiv="refresh" content="0;url=/curioid/">
  <title>CURIOID</title>
</head>
<body>
  <p>Opening CURIOID. <a href="/curioid/">Continue to CURIOID</a>.</p>
</body>
</html>
HTML

test -s dist/curioid/index.html
test -s dist/curioid/apps/stillwater/index.html
test -s dist/curioid/games/stillwater.html
test -s dist/curioid/app-thumbnails/stillwater.webp
test -s dist/_headers
node -e 'const fs=require("node:fs"); const p="dist/curioid/app-thumbnails/manifest.json"; const rows=JSON.parse(fs.readFileSync(p,"utf8")); if (!rows.some(x=>x.id==="stillwater")) throw new Error("Stillwater is missing from the deployed app thumbnail manifest."); console.log("Pages output ready: " + rows.length + " app entries, including Stillwater.");'
