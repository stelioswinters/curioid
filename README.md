# CURIOID

**Release candidate: v0.1.622**  
**Production release: v0.1.621**  
Experimental browser games, music, art and creative tools.

CURIOID is a static browser-based creative playground. This repository is the source of truth. The website is published from the repository root under `/curioid/`.

## Current source and release state

- **Current combined candidate:** `v0.1.622` on `fix/echonoise-healthcheck-source-audit-20261210`.
- **Review:** [Draft PR #55](https://github.com/stelioswinters/curioid/pull/55), open and unmerged.
- **Production:** `main` remains `v0.1.621` at `d20f7305972ff26100b237c70293bf4bafee7a42`. The candidate has not been merged or deployed to production.
- **Latest candidate scope:** native Doors98 recovery/hit-testing fixes; Food Foundry Discovery Lab and deterministic Expedition; standalone lazy UMBRA, Aether and Echonoise modules; Echonoise Studio Navigator and window/audio dock; refreshed release and offline integrity records.
- **Latest previously verified production Pages baseline:** v0.1.621 deployment run [48121110199](https://github.com/stelioswinters/curioid/actions/runs/48121110199), commit `c3864e0c1908d07d8138660143df4dd179ad2013`. This is a historical production baseline, not the current candidate deployment.
- **Source tree:** 119 tracked files, including `.github/` workflows, tests, release verification, data inventory, security/runbook documentation and `.gitignore`.

Do not merge PR #53 or #54 separately on top of PR #55. Their Doors98 and Food Foundry work is already included in the combined candidate.

## Product structure included in the candidate

- **Doors98 OS:** the dedicated retro computer experience, with the native body-level overlay and viewport hit-testing fix.
- **Sandbox OS:** customizable desktop/app hub hosted by Doors98.
- **Food Foundry:** open-ended Discovery Lab plus a separate seeded six-service Expedition. Existing `food-alchemy` identity and Pantry v2/legacy data are retained.
- **UMBRA:** standalone lazy-loaded studio, keeping the `umbra-os` route and data ownership.
- **Echonoise Studio:** focused studio navigation and window/audio dock, preserving all 12 tools/modes, its `echonoise-os` ID, six storage keys, Kernel/Exchange adapter and optional lazy lexicon.
- **Aether:** standalone knowledge workspace with its existing route and data owner.
- **HYPNOGRAFT:** independent specialist creative-development studio.

The candidate preserves stable project IDs, data namespaces, existing user saves and Kernel/Exchange contracts. Structural migration is not complete: AURA's remaining features still need deliberate destination-by-destination rehoming.

## Verification

The release-marker and metadata update has passed the local exact-tree preflight:

- 83 tracked JavaScript-family files passed the static release verifier syntax check.
- Five Node regression suites passed **81/81** cases.
- Static release verifier passed **669/669** checks.
- The full Playwright/Chromium and offline suite is being rerun by GitHub Actions on the new `v0.1.622` commit; do not treat the previous candidate's browser result as proof for this new commit.
- The previous combined candidate's Health Check reported 173 passes, 0 failures and 11 warnings. The `.622` exact-head diagnostic result will be recorded after its Actions run.

Run the checks locally from the repository root with Node.js:

```sh
for file in .github/scripts/*.cjs .github/scripts/*.mjs; do
  node --check "$file"
done
node --test .github/scripts/test-duo-property-rush.cjs
node --test .github/scripts/test-duo-peer-auth.cjs
node --test .github/scripts/test-duo-peer-transport.cjs
node --test .github/scripts/test-curioid-home-layout.cjs
node --test .github/scripts/test-github-workflow-safety.cjs
node .github/scripts/report-curioid-release-hashes.cjs
node .github/scripts/verify-curioid-release.mjs
```

## External checks still open

- The candidate is not deployed to production. Re-run Pages artifact parity after an owner-approved merge.
- The custom-domain HTML, service worker, asset bytes, cache behavior and response headers remain unverified because automated production access receives a Cloudflare challenge.
- Physical Android/iOS, broader keyboard/touch/screen-reader/zoom, real two-device DUO relay/reconnect/adverse-network tests, full-system backup/restore and human Food Foundry/Spark Palace/DUO balance playtesting remain open.
- Performance needs representative low-end and modern-device measurements. Local CI samples are not field Core Web Vitals.
- AURA still has ten other components besides ChromaForge that need destination decisions; do not remove its shell or storage owner before those features and state contracts are preserved.

## Source and release safety

- Keep `main` and the candidate branch distinct until review, exact-head CI and owner-side release checks are complete.
- Do not reset browser storage, user databases or app save namespaces during development.
- When changing published assets, update every affected SRI value, root and nested service-worker SHA-256 manifest, page markers, release audit, tests and handover. Never weaken a failing integrity assertion.
- The Actions source ZIP is a source snapshot, not a Git repository; it intentionally excludes `.git/`, local dependencies, browser profiles and visitor data.
- The Actions cleanup workflow is manual-only and age-limited. Never add a scheduled delete-all cleanup.

## Important source areas

- `index.html` — homepage, discovery catalogue, shared shell and release identity.
- `site-runtime-current.js`, `projects-core.js`, `projects-category-*.js` — runtime, app loading and catalogue modules.
- `projects-os-food-foundry*.js`, `projects-os-umbra.js`, `projects-os-echonoise.js`, `projects-os-aether.js` — on-demand specialist application binders.
- `duo.html`, `duo-*.js` — DUO game catalogue, engines, rules and peer transport.
- `spark-palace*.js` and `spark-palace.html` — Spark Palace game and persistence adapters.
- `hypnograft/` — HYPNOGRAFT workspace, modules and nested offline worker.
- `.github/scripts/` and `.github/workflows/` — tests, release verification, backups and maintenance safeguards.
- `release-audit.json` — current release metrics, findings and explicit verification limitations.
