#!/usr/bin/env bash
set -Eeuo pipefail

ROOT="$(pwd)"
SOURCE_ARCHIVE="$ROOT/CURIOID.zip"
SITE_ROOT="$ROOT/website/v2"

# Pages built-in commit environment values can remain stale across some
# orchestration paths. The checked-out repository HEAD is the source of truth
# for this exact build. Pin every downstream release-marker, policy and Worker
# generator to one immutable commit before any of them run.
if git -C "$ROOT" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  checked_out_commit="$(git -C "$ROOT" rev-parse --verify 'HEAD^{commit}')"
  if [[ ! "$checked_out_commit" =~ ^[0-9a-f]{40,64}$ ]]; then
    echo "The checked-out CURIOID commit SHA is invalid." >&2
    exit 1
  fi
  if [[ -n "${CF_PAGES_COMMIT_SHA:-}" && "$CF_PAGES_COMMIT_SHA" != "$checked_out_commit" ]]; then
    echo "::warning::CF_PAGES_COMMIT_SHA did not match the checked-out source; using exact Git HEAD for this build."
  fi
  export CF_PAGES_COMMIT_SHA="$checked_out_commit"
  export GITHUB_SHA="$checked_out_commit"
  echo "CURIOID release identity pinned to checked-out source commit: $checked_out_commit"
else
  echo "A Git checkout is required to build a verifiable CURIOID production release." >&2
  exit 1
fi

run_logged() {
  local label="$1"
  shift
  local status=0
  local started="$SECONDS"
  echo "=== START: $label ==="
  # Stream output as it happens. Buffering long commands in a temporary file
  # made Cloudflare Pages builds look frozen and hid which step was running.
  if "$@" 2>&1; then
    echo "=== PASS: $label ($((SECONDS - started))s) ==="
  else
    status=$?
    echo "=== FAIL: $label (exit $status; $((SECONDS - started))s) ==="
  fi
  return "$status"
}

command -v node >/dev/null 2>&1 || { echo "Node.js is required." >&2; exit 1; }
run_logged "Validate the required Node.js runtime" timeout --signal=TERM --kill-after=20s 1m node -e 'const [major, minor, patch] = process.versions.node.split(".").map(Number); if (major < 22 || (major === 22 && (minor < 23 || (minor === 23 && patch < 5)))) throw new Error("CURIOID requires Node.js >=22.23.5; found " + process.versions.node);'
test -f "$SOURCE_ARCHIVE" || { echo "CURIOID.zip is missing." >&2; exit 1; }

run_logged "Validate CURIOID source archive (4-minute limit)" timeout --signal=TERM --kill-after=20s 4m unzip -tq "$SOURCE_ARCHIVE"
run_logged "Remove previous extracted website (2-minute limit)" timeout --signal=TERM --kill-after=20s 2m rm -rf "$ROOT/website"
mkdir -p "$ROOT/website"
run_logged "Extract CURIOID website archive (4-minute limit)" timeout --signal=TERM --kill-after=20s 4m unzip -q "$SOURCE_ARCHIVE" -d "$ROOT/website"
run_logged "Check Chromatic Fossils performance patch syntax" timeout --signal=TERM --kill-after=20s 1m node --check "$ROOT/.github/scripts/patch-chromatic-fossils-performance.mjs"

run_logged "Check HYPNOGRAFT Career Suite module consolidation syntax" timeout --signal=TERM --kill-after=20s 1m node --check "$ROOT/.github/scripts/patch-hypnograft-career-sync.mjs"
run_logged "Inline HYPNOGRAFT Career Suite sync and refresh SRI/offline hashes" timeout --signal=TERM --kill-after=20s 2m node "$ROOT/.github/scripts/patch-hypnograft-career-sync.mjs" "$ROOT/website/hypnograft"

run_logged "Check Spark Palace source inspector syntax" timeout --signal=TERM --kill-after=20s 1m node --check "$ROOT/.github/scripts/inspect-spark-palace-source.mjs"
run_logged "Inspect extracted Spark Palace source (3-minute limit)" timeout --signal=TERM --kill-after=20s 3m node "$ROOT/.github/scripts/inspect-spark-palace-source.mjs" "$ROOT/website"
run_logged "Check legacy sidebar restore syntax" timeout --signal=TERM --kill-after=20s 1m node --check "$ROOT/.github/scripts/restore-legacy-sidebar-link.mjs"
run_logged "Restore legacy sidebar link (3-minute limit)" timeout --signal=TERM --kill-after=20s 3m node "$ROOT/.github/scripts/restore-legacy-sidebar-link.mjs" "$ROOT/website"
run_logged "Check app critical CSS placement patch syntax" timeout --signal=TERM --kill-after=20s 1m node --check "$ROOT/.github/scripts/optimize-app-critical-styles.mjs"
run_logged "Prevent Espen Pro and Aether first-paint layout shifts" timeout --signal=TERM --kill-after=20s 2m node "$ROOT/.github/scripts/optimize-app-critical-styles.mjs" "$ROOT/website"
run_logged "Check Moth Census global CSS patch syntax" timeout --signal=TERM --kill-after=20s 1m node --check "$ROOT/.github/scripts/patch-moth-census-global-css.mjs"
run_logged "Remove Moth Census Lightning CSS global-selector warnings" timeout --signal=TERM --kill-after=20s 2m node "$ROOT/.github/scripts/patch-moth-census-global-css.mjs" "$ROOT/website"

for required in \
  "$SITE_ROOT/package.json" \
  "$SITE_ROOT/package-lock.json" \
  "$SITE_ROOT/astro.config.mjs" \
  "$SITE_ROOT/src/pages/index.astro" \
  "$SITE_ROOT/src/pages/apps/stillwater/index.astro" \
  "$SITE_ROOT/public/games/stillwater.html"; do
  test -f "$required" || { echo "Required CURIOID source is missing: $required" >&2; exit 1; }
done
echo "=== PASS: Verify all required CURIOID source inputs ==="

run_logged "Check shared text-flow patch syntax" timeout --signal=TERM --kill-after=20s 1m node --check .github/scripts/fix-shared-text-flow.mjs
run_logged "Fix shared text flow (4-minute limit)" timeout --signal=TERM --kill-after=20s 4m node .github/scripts/fix-shared-text-flow.mjs "$ROOT/website"
run_logged "Check release-version patch syntax" timeout --signal=TERM --kill-after=20s 1m node --check .github/scripts/bump-curioid-release.mjs
run_logged "Bump CURIOID release version (3-minute limit)" timeout --signal=TERM --kill-after=20s 3m node .github/scripts/bump-curioid-release.mjs "$SITE_ROOT"
run_logged "Assemble compressed MIRRORMIND source bundle" bash -c 'cat "$1"/.github/scripts/assets/mirrormind.html.br.b64.part-* > "$1"/.github/scripts/assets/mirrormind.html.br.b64' _ "$ROOT"
run_logged "Check MIRRORMIND integration script syntax" timeout --signal=TERM --kill-after=20s 1m node --check .github/scripts/integrate-mirrormind.mjs
run_logged "Integrate MIRRORMIND and synchronize catalogue audits" timeout --signal=TERM --kill-after=20s 3m node .github/scripts/integrate-mirrormind.mjs "$SITE_ROOT"
run_logged "Check locked build preparation syntax" timeout --signal=TERM --kill-after=20s 1m node --check .github/scripts/prepare-curioid-build.mjs
run_logged "Prepare locked CURIOID build (4-minute limit)" timeout --signal=TERM --kill-after=20s 4m node .github/scripts/prepare-curioid-build.mjs "$SITE_ROOT"
run_logged "Check live polish patch syntax" timeout --signal=TERM --kill-after=20s 1m node --check .github/scripts/apply-live-polish.mjs
run_logged "Apply live polish (4-minute limit)" timeout --signal=TERM --kill-after=20s 4m node .github/scripts/apply-live-polish.mjs "$SITE_ROOT"
run_logged "Check Site Control Panel overlay syntax" timeout --signal=TERM --kill-after=20s 1m node --check .github/scripts/apply-site-control-panel-overlay.mjs
run_logged "Apply Site Control Panel overlay (4-minute limit)" timeout --signal=TERM --kill-after=20s 4m node .github/scripts/apply-site-control-panel-overlay.mjs "$SITE_ROOT"
run_logged "Check Health Check enhancement syntax" timeout --signal=TERM --kill-after=20s 1m node --check .github/scripts/enhance-health-check.mjs
run_logged "Enhance Health Check (4-minute limit)" timeout --signal=TERM --kill-after=20s 4m node .github/scripts/enhance-health-check.mjs "$SITE_ROOT"
run_logged "Check sidebar Health Check compatibility patch syntax" timeout --signal=TERM --kill-after=20s 1m node --check .github/scripts/patch-sidebar-health-diagnostics.mjs
run_logged "Align Health Check diagnostics with the six sidebar intent buttons" timeout --signal=TERM --kill-after=20s 2m node .github/scripts/patch-sidebar-health-diagnostics.mjs "$SITE_ROOT"

run_logged "Check human-copy cleanup syntax" timeout --signal=TERM --kill-after=20s 1m node --check "$ROOT/.github/scripts/clean-human-copy.mjs"
run_logged "Clean generated human copy (4-minute limit)" timeout --signal=TERM --kill-after=20s 4m node "$ROOT/.github/scripts/clean-human-copy.mjs" "$ROOT"
run_logged "Check source syntax auditor" timeout --signal=TERM --kill-after=20s 1m node --check "$ROOT/.github/scripts/audit-source-syntax.mjs"
run_logged "Audit source syntax (4-minute limit)" timeout --signal=TERM --kill-after=20s 4m node "$ROOT/.github/scripts/audit-source-syntax.mjs" "$ROOT"
run_logged "Check Doors98 native-view lazy-mount patch syntax" timeout --signal=TERM --kill-after=20s 1m node --check "$ROOT/.github/scripts/patch-doors98-lazy-native-panel.mjs"
run_logged "Park hidden Doors98 native views after bootstrap for on-demand mounting" timeout --signal=TERM --kill-after=20s 2m node "$ROOT/.github/scripts/patch-doors98-lazy-native-panel.mjs" "$SITE_ROOT"
run_logged "Check Doors98 Start Menu lazy-mount patch syntax" timeout --signal=TERM --kill-after=20s 1m node --check "$ROOT/.github/scripts/patch-doors98-lazy-start-menu.mjs"
run_logged "Park closed Doors98 Start Menu catalogue after bootstrap for on-demand mounting" timeout --signal=TERM --kill-after=20s 2m node "$ROOT/.github/scripts/patch-doors98-lazy-start-menu.mjs" "$SITE_ROOT"

cd "$SITE_ROOT"

# Cloudflare Pages caches the project-level .npm directory between builds.
# Keep the Playwright browser binaries there, outside website/ because the source
# archive is re-extracted on each build and would otherwise delete the cache.
export PLAYWRIGHT_BROWSERS_PATH="$ROOT/.npm/ms-playwright"
mkdir -p "$PLAYWRIGHT_BROWSERS_PATH"

install_cached_chromium() {
  local attempt
  local installed=0
  for attempt in 1 2 3; do
    echo "Playwright Chromium install attempt $attempt/3 (maximum 4 minutes each)."
    if timeout --signal=TERM --kill-after=20s 4m npx playwright install chromium; then
      if node --input-type=module <<'NODE'
import { createRequire } from 'node:module';
const require = createRequire(process.cwd() + '/package.json');
const { chromium } = require('playwright');
const browser = await chromium.launch({ headless: true });
console.log('Cloudflare Pages Chromium ready: ' + browser.version());
await browser.close();
NODE
      then
        installed=1
        break
      else
        echo "Chromium binary exists but the launch smoke test failed on attempt $attempt."
      fi
    else
      echo "Playwright Chromium install failed or timed out on attempt $attempt."
    fi
    if [[ "$attempt" -lt 3 ]]; then
      sleep "$((attempt * 5))"
    fi
  done
  if [[ "$installed" -ne 1 ]]; then
    echo "::error::Could not install and launch Playwright Chromium after three bounded attempts. The cached browser path is $PLAYWRIGHT_BROWSERS_PATH."
    return 1
  fi
}

node --check "$ROOT/.github/scripts/patch-spark-palace-pages-origin.mjs"
run_logged "Trust canonical Pages origin in Spark Palace wallet bridge" node "$ROOT/.github/scripts/patch-spark-palace-pages-origin.mjs" "$ROOT/website/spark-palace.html"
run_logged "Install dependencies (6-minute limit)" timeout --signal=TERM --kill-after=20s 6m npm install --save-dev @types/node@^26 --no-audit --no-fund
run_logged "Dependency security audit (5-minute limit)" timeout --signal=TERM --kill-after=20s 5m npm audit --audit-level=low
run_logged "Astro production build (10-minute limit)" timeout --signal=TERM --kill-after=20s 10m npm run build
run_logged "Optimize Chromatic Fossils compiled runtime (2-minute limit)" timeout --signal=TERM --kill-after=20s 2m node "$ROOT/.github/scripts/patch-chromatic-fossils-performance.mjs" dist
run_logged "Syntax-check optimized Chromatic Fossils runtime" node --check dist/games/digital-art/legacy-category.js
node --check "$ROOT/.github/scripts/verify-moth-census-stylesheet.mjs"
run_logged "Verify Moth Census stylesheet assets before publication" node "$ROOT/.github/scripts/verify-moth-census-stylesheet.mjs" dist
node --check "$ROOT/.github/scripts/patch-built-release-labels.mjs"
run_logged "Normalize compiled release labels, including standalone STRATUM V" node "$ROOT/.github/scripts/patch-built-release-labels.mjs" dist
node --check "$ROOT/.github/scripts/verify-spark-palace-pages-origin.mjs"
run_logged "Verify Spark Palace wallet handshake origin and CSP pin" node "$ROOT/.github/scripts/verify-spark-palace-pages-origin.mjs" dist
run_logged "Install cached Playwright Chromium with retries and launch smoke test" install_cached_chromium
run_logged "Capture app thumbnails (12-minute limit)" timeout --signal=TERM --kill-after=20s 12m node ../../.github/scripts/capture-app-thumbnails.mjs
run_logged "Refine homepage output" node ../../.github/scripts/refine-homepage-output.mjs dist
run_logged "Export initial edge security policy" node ../../.github/scripts/export-edge-security-policy.mjs dist
run_logged "Fix canonical routes" node ../../.github/scripts/fix-curioid-canonical.mjs dist
run_logged "Astro type and accessibility checks (8-minute limit)" bash -c '
  report="$(mktemp)"
  clean_report="$(mktemp)"
  trap '\''rm -f "$report" "$clean_report"'\'' EXIT
  set +e
  timeout --signal=TERM --kill-after=20s 8m npx astro check >"$report" 2>&1
  status=$?
  set -e
  # Astro color output inserts ANSI codes between severity and TS code, which
  # makes simple grep filters miss the fatal diagnostics. Normalize first.
  sed -E "s/\x1B\\[[0-9;]*[[:alpha:]]//g" "$report" > "$clean_report"
  echo "Astro diagnostics summary (ANSI-stripped):"
  grep -n -i -E "error|Result|[0-9]+ errors?|[0-9]+ warnings?" "$clean_report" | tail -n 260 || true
  if [[ "$status" -ne 0 ]]; then
    echo "::error::Astro type/accessibility check failed with exit code $status. Fatal diagnostics follow."
    grep -F -n -B 2 -A 4 "ts(" "$clean_report" | tail -n 900 || true
    echo "Last 100 lines of the ANSI-stripped Astro report:"
    tail -n 100 "$clean_report"
  fi
  exit "$status"
'
run_logged "Fix Doors98 chunk base" node ../../.github/scripts/fix-doors98-build-chunk-base.mjs dist
run_logged "Fix standalone app entry runtime" node ../../.github/scripts/fix-app-entry-runtime.mjs dist
node --input-type=module -e "import fs from 'node:fs'; import zlib from 'node:zlib'; fs.writeFileSync('/tmp/patch-stratum-v-audio.mjs', zlib.gunzipSync(fs.readFileSync('../../.github/scripts/patch-stratum-v-audio.mjs.gz')))"
node --check /tmp/patch-stratum-v-audio.mjs
run_logged "Stabilize STRATUM V high-Z stereo audio" node /tmp/patch-stratum-v-audio.mjs dist
node --check ../../.github/scripts/verify-stratum-v-audio-regression.mjs
run_logged "Verify STRATUM V high-pitch/high-Z audio stability" node ../../.github/scripts/verify-stratum-v-audio-regression.mjs dist

for file in \
  dist/index.html \
  dist/_headers \
  dist/edge-security-policy.json \
  "dist/edge-security-policy-${CF_PAGES_COMMIT_SHA}.json" \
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

# Delay the Pages root rewrite until the release HTML and service-worker registration
# have reached their final bytes. This preserves the exact primary-site bootstrap hash.
node --check ../../.github/scripts/export-edge-security-policy.mjs
run_logged "Re-export final root-based Pages edge policy after header transforms" node ../../.github/scripts/export-edge-security-policy.mjs dist
node --check ../../.github/scripts/patch-stillwater-worker-policy.mjs
run_logged "Allow exact Stillwater style hashes in generated Pages policy" node ../../.github/scripts/patch-stillwater-worker-policy.mjs dist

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
node --check ../../.github/scripts/apply-live-qol.mjs
run_logged "Apply live performance, accessibility and diagnostics QoL pass" node ../../.github/scripts/apply-live-qol.mjs dist
node --input-type=module -e "import fs from 'node:fs'; import zlib from 'node:zlib'; fs.writeFileSync('/tmp/apply-outsider-qol.mjs', zlib.brotliDecompressSync(fs.readFileSync('../../.github/scripts/apply-outsider-qol.mjs.br')))"
node --check /tmp/apply-outsider-qol.mjs
CURIOID_STRATUM_PATCH=/tmp/patch-stratum-v-audio.mjs run_logged "Apply expanded discovery, LISTEN and diagnostics QoL" node /tmp/apply-outsider-qol.mjs dist
node --check "$ROOT/.github/scripts/fix-health-check-catalogue-identity.mjs"
run_logged "Count unique catalogue apps without flagging cross-category placements" node "$ROOT/.github/scripts/fix-health-check-catalogue-identity.mjs" dist
node --check "$ROOT/.github/scripts/fix-homepage-intent-categories.mjs"
run_logged "Correct homepage LISTEN, WORK and EXPERIMENT intent metadata" node "$ROOT/.github/scripts/fix-homepage-intent-categories.mjs" dist
node --check "$ROOT/.github/scripts/patch-sidebar-intent-navigation.mjs"
run_logged "Consolidate six intent categories and keyword search in sidebar" node "$ROOT/.github/scripts/patch-sidebar-intent-navigation.mjs" dist
node --check "$ROOT/.github/scripts/patch-homepage-pointer-targets.mjs"
run_logged "Raise homepage settings checkbox targets to 24px" node "$ROOT/.github/scripts/patch-homepage-pointer-targets.mjs" dist

echo "=== START: Final production release finalization ==="
run_logged "Check protected output cleanup script syntax" node --check "$ROOT/.github/scripts/apply-protected-output-copy-cleanup.mjs"
run_logged "Normalize protected DUO copies and generated output text" node "$ROOT/.github/scripts/apply-protected-output-copy-cleanup.mjs" "$SITE_ROOT"
node --check "$ROOT/.github/scripts/patch-espen-pro-startup-layout.mjs"
run_logged "Prevent Espen Pro startup grid layout shift before first paint" node "$ROOT/.github/scripts/patch-espen-pro-startup-layout.mjs" dist
node --check "$ROOT/.github/scripts/patch-espen-pro-critical-startup.mjs"
run_logged "Reserve Espen Pro Minimal View geometry before external stylesheets" node "$ROOT/.github/scripts/patch-espen-pro-critical-startup.mjs" dist
node --check ../../.github/scripts/apply-interaction-fixes.mjs
run_logged "Reapply Basic/Expert and dismissal fixes after all QOL output transforms" node ../../.github/scripts/apply-interaction-fixes.mjs dist
node --check ../../.github/fast-patch/enhance-performance-diagnostics.mjs
run_logged "Reapply idempotent diagnostics after all content mutations" node ../../.github/fast-patch/enhance-performance-diagnostics.mjs dist
node --check "$ROOT/.github/scripts/patch-sidebar-health-diagnostics.mjs"
run_logged "Remove retired sidebar diagnostics after final transforms" node "$ROOT/.github/scripts/patch-sidebar-health-diagnostics.mjs" dist
node --check "$ROOT/.github/scripts/fix-health-check-catalogue-identity.mjs"
run_logged "Refresh final Health Check integrity after sidebar cleanup" node "$ROOT/.github/scripts/fix-health-check-catalogue-identity.mjs" dist
node --check ../../.github/scripts/patch-stillwater-worker-policy.mjs
run_logged "Re-seal Stillwater CSP after final output cleanup" node ../../.github/scripts/patch-stillwater-worker-policy.mjs dist
node --check ../../.github/scripts/patch-built-release-labels.mjs
run_logged "Normalize final release labels after all output transforms" node ../../.github/scripts/patch-built-release-labels.mjs dist
node --check ../../.github/scripts/verify-curioid-release.mjs
run_logged "Verify all final release labels including standalone STRATUM V" node ../../.github/scripts/verify-curioid-release.mjs .
run_logged "Check production release marker script syntax" node --check "$ROOT/.github/scripts/write-production-release-marker.mjs"
run_logged "Stamp exact production release marker" node "$ROOT/.github/scripts/write-production-release-marker.mjs" dist
run_logged "Final production output syntax and text audit" node ../../.github/scripts/audit-source-syntax.mjs dist
node --check ../../.github/scripts/patch-live-health-check-report.mjs
run_logged "Connect ALL shortcut and repair Health Check header probe" node ../../.github/scripts/patch-live-health-check-report.mjs dist
node --check ../../.github/scripts/patch-service-worker-cache.mjs
run_logged "Repair service-worker caches and unversioned script revalidation" node ../../.github/scripts/patch-service-worker-cache.mjs dist
node --check "$ROOT/.github/scripts/patch-live-catalogue-count.mjs"
run_logged "Stamp Control Panel count from the validated unique catalogue manifest" node "$ROOT/.github/scripts/patch-live-catalogue-count.mjs" dist
# Preserve the exact custom-domain CSP before transforming this Pages
# build into its separate hostname-root alias. The deploy gate compares this
# immutable policy fingerprint with the independent primary build.
node --check ../../.github/scripts/patch-inline-script-csp.mjs
run_logged "Finalize primary custom-domain inline-script CSP" node ../../.github/scripts/patch-inline-script-csp.mjs dist
node --check ../../.github/scripts/export-edge-security-policy.mjs
run_logged "Export primary custom-domain edge policy" node ../../.github/scripts/export-edge-security-policy.mjs dist
node --check ../../.github/scripts/patch-stillwater-worker-policy.mjs
run_logged "Seal primary custom-domain app and Stillwater style CSP" node ../../.github/scripts/patch-stillwater-worker-policy.mjs dist
node --check "$ROOT/.github/scripts/remove-retired-origin-access.mjs"
run_logged "Remove retired custom-domain trust and align Pages diagnostics" node "$ROOT/.github/scripts/remove-retired-origin-access.mjs" dist
node --check ../../.github/scripts/write-production-release-marker.mjs
run_logged "Stamp primary custom-domain release identity" node ../../.github/scripts/write-production-release-marker.mjs dist
node --check ../../.github/scripts/finalize-edge-security-release.mjs
run_logged "Bind primary custom-domain policy fingerprint" node ../../.github/scripts/finalize-edge-security-release.mjs dist
node --check ../../.github/scripts/publish-primary-edge-policy.mjs
run_logged "Validate and capture exact primary custom-domain policy" node ../../.github/scripts/publish-primary-edge-policy.mjs capture dist "$ROOT/.curioid-primary-policy"

# Capture the nested custom-domain bootstrap only after every HTML mutation and
# release-version alignment. The generated verifier then requires this exact hash
# on every nested route before the alias can deploy.
node --check ../../.github/scripts/rewrite-curioid-pages-root.mjs
run_logged "Rewrite final Pages HTML to hostname root and refresh CSP/SRI" node ../../.github/scripts/rewrite-curioid-pages-root.mjs dist
node --check "$ROOT/.github/scripts/fix-duo-legacy-route.mjs"
run_logged "Repair DUO companion links and preserve its canonical launch route" node "$ROOT/.github/scripts/fix-duo-legacy-route.mjs" dist
node --check ../../.github/scripts/publish-primary-edge-policy.mjs
run_logged "Publish immutable primary custom-domain policy beside the Pages alias" node ../../.github/scripts/publish-primary-edge-policy.mjs publish dist "$ROOT/.curioid-primary-policy"
node --check "$ROOT/.github/scripts/patch-pages-text-compression.mjs"
run_logged "Restore Cloudflare edge compression after root rewrite" node "$ROOT/.github/scripts/patch-pages-text-compression.mjs" dist
# Derive exact inline style hashes only after the hostname-root rewrite. The CSP
# hashes are over final response bytes; pre-rewrite hashes are not valid after URL rewrites.
node --check ../../.github/scripts/export-edge-security-policy.mjs
run_logged "Export rewritten Pages headers before exact style hash derivation" node ../../.github/scripts/export-edge-security-policy.mjs dist
node --check ../../.github/scripts/patch-stillwater-worker-policy.mjs
run_logged "Derive exact CSP style hashes from final Pages HTML" node ../../.github/scripts/patch-stillwater-worker-policy.mjs dist
node --check ../../.github/scripts/patch-inline-script-csp.mjs
run_logged "Allow only browser-observed inline script hashes in CSP" node ../../.github/scripts/patch-inline-script-csp.mjs dist
# Refresh the exported policy from the final root-based _headers file before
node --check ../../.github/scripts/export-edge-security-policy.mjs
run_logged "Export final root-based CSP and cache headers for Advanced Mode" node ../../.github/scripts/export-edge-security-policy.mjs dist
node --check ../../.github/scripts/export-edge-security-policy.mjs
run_logged "Publish immutable edge policy from final CSP headers" node ../../.github/scripts/export-edge-security-policy.mjs dist
node --check ../../.github/scripts/patch-stillwater-worker-policy.mjs
run_logged "Restore exact Stillwater and app style hashes after final export" node ../../.github/scripts/patch-stillwater-worker-policy.mjs dist
node --check "$ROOT/.github/scripts/remove-retired-origin-access.mjs"
run_logged "Remove retired custom-domain trust and align Pages diagnostics" node "$ROOT/.github/scripts/remove-retired-origin-access.mjs" dist
node --check ../../.github/scripts/finalize-edge-security-release.mjs
run_logged "Bind immutable CSP policy to the exact release fingerprint" node ../../.github/scripts/finalize-edge-security-release.mjs dist
node -e 'const fs=require("node:fs"); const commit=process.env.CF_PAGES_COMMIT_SHA||""; if(!/^[a-f0-9]{40,64}$/i.test(commit)) throw new Error("Cloudflare Pages commit SHA is unavailable for immutable security-policy verification."); const stable=JSON.parse(fs.readFileSync("dist/edge-security-policy.json","utf8")); const immutablePath="dist/edge-security-policy-"+commit.toLowerCase()+".json"; if(!fs.existsSync(immutablePath)) throw new Error("Exact immutable release security policy is missing: "+immutablePath); const immutable=JSON.parse(fs.readFileSync(immutablePath,"utf8")); if(stable.version!==1||immutable.version!==1||stable.fingerprint!==immutable.fingerprint||JSON.stringify(stable.rules)!==JSON.stringify(immutable.rules)) throw new Error("Immutable release policy does not exactly match the final stable security policy."); console.log("Verified immutable edge policy for "+commit+" with fingerprint "+stable.fingerprint+".");'
node --check "$ROOT/.github/scripts/verify-published-script-csp.mjs"
run_logged "Verify nested custom-domain script CSP and immutable route policies" node "$ROOT/.github/scripts/verify-published-script-csp.mjs" dist
run_logged "Check final service worker syntax" node --check dist/service-worker-current.js
run_logged "Reapply Chromatic Fossils optimization after all output transforms" node "$ROOT/.github/scripts/patch-chromatic-fossils-performance.mjs" dist
run_logged "Syntax-check final Chromatic Fossils runtime" node --check dist/games/digital-art/legacy-category.js
node --check "$ROOT/.github/scripts/patch-curioids-battle-replay-layout.mjs"
run_logged "Remove Curioids battle-replay synchronous layout read and refresh SRI" node "$ROOT/.github/scripts/patch-curioids-battle-replay-layout.mjs" dist
run_logged "Syntax-check optimized Curioids runtime" node --check dist/games/apps/curioids/curioids-app.js
node --check ../../.github/scripts/finalize-site-control-panel-sri.mjs
run_logged "Refresh final lazy Control Panel SRI after all output transforms" node ../../.github/scripts/finalize-site-control-panel-sri.mjs dist
node --check "$ROOT/.github/scripts/patch-live-app-aria-semantics.mjs"
run_logged "Normalize labelled app control groups and retire invalid navigation list role" node "$ROOT/.github/scripts/patch-live-app-aria-semantics.mjs" dist
# The Paint lazy-allocation patch must be the final writer for the Doors98 HTML
# and runtime. Earlier build transforms intentionally precede this step.
node --check "$ROOT/.github/scripts/patch-doors98-lazy-paint-canvas.mjs"
run_logged "Finalize Doors98 Paint lazy allocation after all HTML transforms" node "$ROOT/.github/scripts/patch-doors98-lazy-paint-canvas.mjs" dist
run_logged "Syntax-check final lazily allocated Doors98 runtime" node --check dist/generated/doors98.js
run_logged "Verify final Pages asset and Health Check integrity" node ../../.github/scripts/verify-diagnostics-integrity.mjs dist --worker-policy
run_logged "Verify homepage interaction dismissal SRI pin" node -e 'const fs=require("node:fs"); const html=fs.readFileSync("dist/index.html","utf8"); if (!html.includes("/interaction-dismissals.js") || !html.includes("integrity=")) throw new Error("Homepage does not load the globally pinned interaction dismissal controller.");'
run_logged "Verify lazy Control Panel bootstrap and static cache strategy" node -e 'const fs=require("node:fs"); const h=fs.readFileSync("dist/index.html","utf8"); if (!h.includes("CURIOID_LAZY_CONTROL_PANEL_LOADER_V1") || !h.includes("data-panel-sri=")) throw new Error("Homepage does not contain the SRI-pinned lazy Control Panel bootstrap."); const sw=fs.readFileSync("dist/service-worker-current.js","utf8"); if (!sw.includes("CURIOID_CACHE_FIRST_STATIC_V1")) throw new Error("The live static-cache strategy is missing.");'
run_logged "Compact Pages headers and generate fingerprint-bound Advanced Mode worker" node "$ROOT/.github/scripts/write-pages-advanced-worker.mjs" dist
node --check "$ROOT/.github/scripts/verify-pages-only-origin.mjs"
run_logged "Verify Pages-only production origin closure across every published text asset" node "$ROOT/.github/scripts/verify-pages-only-origin.mjs" dist
node -e 'const fs=require("node:fs"),crypto=require("node:crypto"); const p=JSON.parse(fs.readFileSync("dist/edge-security-policy.json","utf8")); const fp=crypto.createHash("sha256").update(JSON.stringify({version:p.version,source:p.source,rules:p.rules})).digest("hex"); if(fp!==p.fingerprint) throw new Error("Final edge-policy fingerprint mismatch."); console.log("Final edge-policy fingerprint is exact: "+fp);'
run_logged "Verify final Pages Advanced Mode worker syntax" node --check dist/_worker.js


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
  dist/_worker.js \
  dist/curioid-release.json \
  dist/.well-known/curioid-release.json; do
  test -s "$file" || { echo "Missing or empty root-based Pages output: $file" >&2; exit 1; }
done

node -e 'const fs=require("node:fs"); const rows=JSON.parse(fs.readFileSync("dist/app-thumbnails/manifest.json","utf8")); const app=rows.find(x=>x.id==="stillwater"); if (!app || !String(app.route||"").includes("apps/stillwater/")) throw new Error("Stillwater is missing or has an invalid root-based route."); console.log("Pages root output ready: " + rows.length + " app entries, including Stillwater.");'
node -e 'const fs=require("node:fs"); const h=fs.readFileSync("dist/index.html","utf8"); const body=h.split("https://curioid.pages.dev/").join(""); if (!h.includes("CURIOID") || body.includes("/curioid/")) throw new Error("Homepage still contains nested /curioid URLs."); if (!h.includes("https://curioid.pages.dev/")) throw new Error("Pages-root canonical URL was not preserved.");'
node -e 'const fs=require("node:fs"); const r=fs.readFileSync("dist/_redirects","utf8"); if (!r.includes("/curioid/* /:splat 301")) throw new Error("Legacy route redirects are missing."); const m=JSON.parse(fs.readFileSync("dist/manifest.webmanifest","utf8")); if(m.start_url!=="/"||m.scope!=="/") throw new Error("PWA manifest must use the Pages root scope."); const sw=fs.readFileSync("dist/service-worker-current.js","utf8"); const singleScope="SCOPE_PATH = "+String.fromCharCode(39)+"/"+String.fromCharCode(39)+";"; if(!sw.includes("SCOPE_PATH = \"/\";") && !sw.includes(singleScope)) throw new Error("Service worker scope must be /");'
node -e 'const fs=require("node:fs"); for (const file of ["dist/curioid-release.json","dist/.well-known/curioid-release.json"]) { const marker=JSON.parse(fs.readFileSync(file,"utf8")); const expected=process.env.CF_PAGES_COMMIT_SHA; if (!expected || marker.commit!==expected || marker.branch!=="main" || marker.environment!=="production") throw new Error("The published release marker does not identify this exact Cloudflare production commit: " + file); } console.log("Root and well-known release markers verified for " + process.env.CF_PAGES_COMMIT_SHA + ".");'

node --check ../../.github/scripts/static-preview-server.mjs

# Run the exhaustive browser suite on the dedicated GitHub QA runner. The
# Cloudflare Pages builder has a tighter memory budget and already builds the
# same assets; duplicating a 59-app Playwright soak there can terminate the
# production build after the output is complete. GitHub sets the explicit
# flag below and keeps every acceptance test mandatory before publishing.
if [[ "${CF_PAGES:-0}" != "1" || "${CURIOID_GITHUB_FULL_QA:-0}" == "1" ]]; then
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
  node --check ../../.github/scripts/verify-doors98-paint-lifecycle.mjs
  run_logged "Verify Doors98 Paint lazy allocation, persistence, undo/redo and export" node ../../.github/scripts/verify-doors98-paint-lifecycle.mjs http://127.0.0.1:4321/
  node --check ../../.github/scripts/verify-doors98-lazy-native-panel.mjs
  run_logged "Verify Doors98 native panel lazy restoration, same-node reuse and state preservation" node ../../.github/scripts/verify-doors98-lazy-native-panel.mjs http://127.0.0.1:4321/
  kill "$preview_pid" 2>/dev/null || true
  wait "$preview_pid" 2>/dev/null || true
  trap - EXIT
else
  echo "Cloudflare Pages build: final static integrity and CSP checks passed; exhaustive browser acceptance and all 59 app-entry tests are enforced by the GitHub QA workflow for this exact commit."
fi

echo "CURIOID Pages verified at the hostname root. App routes are /apps/*, games are /games/*, and the previous /curioid/* path redirects to the root-based routes."
