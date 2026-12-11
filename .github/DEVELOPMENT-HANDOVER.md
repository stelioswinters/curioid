## 11 December 2026 — synchronized candidate CI acceptance

- Candidate HEAD before this documentation checkpoint: `43b84aef114fe4d737ab034fef77daa668d757e8`; current `main` base is synchronized, **339 commits ahead / 0 behind**.
- Exact-head push workflow [#48718149934](https://github.com/stelioswinters/curioid/actions/runs/48718149934): **success**. It passed all five Node suites, JavaScript helper syntax, release-integrity and compatibility verification, full source snapshot packaging, Chromium installation, and real-browser catalogue/offline acceptance. The production/Pages custom-domain probe was skipped by the workflow because the Cloudflare challenge remains an independent owner-side gate.
- Exact-head PR workflow [#48718158140](https://github.com/stelioswinters/curioid/actions/runs/48718158140): remained in progress at the time of this checkpoint; the push workflow's exact same commit has passed the full browser gate.
- GitHub Actions generated full-source artifacts on this exact v0.1.622 candidate commit: source snapshot artifact **16489760281** and verified package artifact **16489246207**. The verified source package is the v0.1.622 candidate, not the recovered v0.1.625 Library ZIP. Repository artifact retention is currently one day.
- Workflow installer correction is verified: Playwright Chromium installed with `npx playwright install chromium`, avoiding the external apt repository failure previously observed with `--with-deps`.
- **Release truth:** PR #55 still contains the v0.1.622 runtime/source tree. The v0.1.625 r1 archive remains a locally verified package, SHA-256 `eb0f1cb946879f4c5a8272f6252d1163ce233d4f6b328e4186167854b8cd9ddf`, but has not been committed to GitHub. Do not treat v0.1.622 CI as acceptance of Espen Pro or v0.1.625.
- PR #55 remains draft/open and unmerged. Human gameplay review, physical-device accessibility, DUO two-device networking, real-profile backup/restore, field-device performance and custom-domain verification remain open owner-side gates. No production merge/deployment or Cloudflare setting change has been performed.

---
## 11 December 2026 — CI/base synchronization update

- Candidate base synchronization: commit `676e824b34b8c3c627b3cf192fd978857449fd72` has the current `main` commit `d99a4cbc17cd752b1c91f8e096f77be4b213dd19` as first parent and the previous candidate head as second parent. The recovered `CURIOID-v0.1.564-WEBSITE-DEPLOYMENT.zip` remains present in the candidate tree; its blob is unchanged. Current comparison: **338 commits ahead, 0 behind**.
- `release-audit.json` now records `full_source_files: 120` to account for the recovered archive which is in the GitHub merge tree but is not a public website asset.
- A CI attempt on `e91f10dd` failed at Playwright dependency installation because the runner's unrelated Microsoft apt source returned HTTP 403. The release workflow now uses `npx playwright install chromium` on Ubuntu 24.04 rather than `install --with-deps`, avoiding that unrelated apt refresh. The workflow safety regression now explicitly requires this command and rejects the apt-dependent variant.
- The next PR run on `df83aca9` reached the static release verifier but correctly exposed the 119-versus-120 merge-tree inventory mismatch; the base synchronization and audit correction above address that cause.
- Refreshed local v0.1.625 package r1 also contains the installer/test correction. It remains separate from this branch: SHA-256 `eb0f1cb946879f4c5a8272f6252d1163ce233d4f6b328e4186167854b8cd9ddf`. Local validation: 106/106 Node tests, 87/87 JavaScript syntax checks, Python helper compile and 701/701 release assertions pass.
- **Remote candidate is still v0.1.622.** None of the reorganized v0.1.625 runtime files, Espen Pro app assets or v0.1.625 release identity have been committed to PR #55 yet. Exact-head tests from this branch must not be presented as validation of v0.1.625.
- PR #55 remains draft/open and must not be merged until the full v0.1.625 tree is committed and passes exact-head browser acceptance plus the documented human/physical/owner gates. PRs #53/#54 remain closed as superseded.

---

## 11 December 2026 — v0.1.625 source recovery and release checkpoint

- Latest Library package: `CURIOID-v0.1.625-FINAL-STANDALONE-GITHUB-SOURCE.zip`, 4,127,731 bytes, 127 source files. SHA-256: `03ba85e940f715aa58c2c50eeebaf7ef5d3a6d836f053f42456bc50badb99ae7`; the adjacent `.sha256` sidecar matches.
- Recovered Espen Pro is present as the standalone `espen-pro.html` route plus `apps/video/espen-pro-app.js`, `apps/video/espen-pro-engine.js`, and `apps/video/espen-pro.css`; the dedicated test is `.github/scripts/test-espen-pro.cjs`.
- Local validation was rerun against the extracted archive: 106/106 Node regression tests passed across seven suites; 87/87 JavaScript-family files passed `node --check`; the Python release helper compiled; static verifier passed 701/701 assertions. The local HTTP smoke for all HTML routes and Espen Pro's three assets returned HTTP 200.
- This is a full, self-contained, no-build-step static source package. It preserves the root public routes/PWA scope and nested HYPNOGRAFT boundary; module code is grouped into `apps/`, `runtime/`, and `data/`.
- **The v0.1.625 package is not yet committed to this remote branch.** PR #55 still contains the v0.1.622 root-oriented tree at `7e517b8c0e7bfa2be70b1061e51a50a13b8fabe8`; the successful Actions runs recorded below apply only to that older tree. Do not merge this PR as though it contains v0.1.625.
- Current `main` advanced to `d99a4cbc17cd752b1c91f8e096f77be4b213dd19` with the recovered v0.1.564 website-deployment archive. Recompute merge-base/ahead/behind when the v0.1.625 tree is applied.
- PRs #53 and #54 remain closed as superseded; their unique feature work is retained in the combined PR #55 history. Do not reopen or merge them separately.

### Next release action
Apply the complete v0.1.625 source tree to this same candidate branch, preserving history and the current main base, then run exact-head GitHub Actions/Playwright on the resulting commit. Keep PR #55 draft until that gate passes and the human/physical/owner-side acceptance items below are resolved or explicitly accepted. No merge, production deployment, DNS/Cloudflare change, cache purge or visitor-data operation is authorized by this checkpoint.

---

# CURIOID Development Handover

**Status:** Active combined candidate. Expanded Health Check correction is committed and exact-head CI/Chromium acceptance passed. Human, physical-device, populated-profile and production-owner gates remain.
**Date:** 10 December 2026
**Repository:** https://github.com/stelioswinters/curioid
**Scope:** This is the single live repository checkpoint. Product decisions and priorities are in the Library master roadmap v4.4.

## Current repository state
- Production: `main` / `d20f7305972ff26100b237c70293bf4bafee7a42` / `v0.1.621`.
- Candidate: `v0.1.622`, branch `fix/echonoise-healthcheck-source-audit-20261210`.
- Latest verified code commit: `fc785db33f179eefcbd1d924b32695d01b4ec665`. This handover refresh is a documentation-only forward commit on the same branch.
- Sole active review: [PR #55](https://github.com/stelioswinters/curioid/pull/55), draft/open, unmerged and not deployed to production.
- PR #53 and #54 are superseded; their unique changes are already in #55. Do not merge them separately.

## Latest Health Check update
The expanded diagnostic module covers registered app routes, live accessibility references and hidden focus, responsive preference styles, same-browser WebRTC loopback, offline Web Audio, image/canvas export, WebGL pixel readback and runtime resource churn.
- Chromium exposed an invalid second `OfflineAudioContext.close()` after `startRendering()`. Commit `fc785db3` removes that call, relies on the context's automatic completion and adds a browser-contract regression.
- The runtime Health Check SHA/SRI, homepage runtime URL/SRI, root service-worker digests and browser test were synchronized in that source commit.
- The WebRTC canary uses same-browser host candidates only. It does not prove two-device relay/network behavior.

## Exact-head verification — `fc785db3`
- Push workflow [#48636241382](https://github.com/stelioswinters/curioid/actions/runs/48636241382): **success**.
- PR workflow [#48636255583](https://github.com/stelioswinters/curioid/actions/runs/48636255583): **success**.
- Five Node suites: **84/84 passed** (22 + 12 + 10 + 30 + 10).
- Release syntax, integrity, inventory and compatibility passed: **669/669** release assertions; 99 public files, 9 HTML documents, 74 JavaScript files, 65 SRI pins, 5 CSP policies, 66 root and 29 nested HYPNOGRAFT worker hashes.
- Playwright/Chromium checked **61 project launches**, **15 workspace aliases**, all **7 categories**, and **48/48 offline precache assets**. There were **0 first-party HTTP failures** and **0 uncaught page errors**.
- At 1365 x 900: **0 horizontal-overflow findings** and **0 truncation findings**. Contrast audit checked **358 elements** with no computed contrast findings; backgrounds using images/gradients were indeterminate.
- Health Check: **184 passed, 0 failures, 12 warnings**. FCP was **244 ms**; LCP/CLS were not exposed, and no app launch was measured in this page session.
- The 12 warnings include test-server-only response-header/MIME/cache observations, a refused non-destructive persistent-storage request, unavailable WebGPU adapter, 9 unresolved live ID references (0 duplicate IDs and 0 focusable candidates in aria-hidden containers), no detected forced-colors or prefers-contrast rules, no measured app-open timing, and a generated image/canvas decode warning. These are visible follow-ups, not failed tests; image/conditional-interface findings need careful review rather than suppression.
- Full GitHub-source archive from exact push run: [artifact 16452500032](https://github.com/stelioswinters/curioid/actions/runs/48636241382/artifacts/16452500032). Extracted ZIP SHA-256: `5046cfcfe897fdc51b5cc1ee100e2be0f33ba67228667b0d4e71aa70a06a94be`; **119 repository files** including `.github/`. Website-only artifact [16451955725](https://github.com/stelioswinters/curioid/actions/runs/48636241382/artifacts/16451955725) is not the full repository archive.

## Preview and production truth
Cloudflare Pages bot reported successful PR preview deployment for commit `fc785db`: https://0057fea3.curioid.pages.dev (branch preview: https://fix-echonoise-healthcheck-so.curioid.pages.dev). This is deployment-bot preview evidence, not an owner-side production custom-domain verification. The live Pages probe was skipped because of the Cloudflare challenge. No production merge/deployment, DNS/Cloudflare setting change, cache purge or visitor-data operation is claimed.

## Local folder reorganization package
- A separate 119-file reorganized source ZIP is prepared at `CURIOID-v0.1.622-optimized-combined-GitHub-source.zip`; SHA-256: `73aa328aae688e54a0a3e5f52c9adb1ab561a381fd67d5833e7ff2a704d7258c`.
- It groups 48 implementation files into `apps/`, `runtime/` and `data/`, while preserving root public HTML routes, PWA manifest, sitemap, robots, root service-worker scope and the `hypnograft/` boundary. Stable IDs, aliases, data stores, backup formats and adapters are retained.
- Local preflight on that reorganized package: **85/85** regression cases, **83/83** JavaScript-family syntax checks and **669/669** static release assertions. Local Playwright was unavailable, so no browser result is claimed for the reorganized tree.
- **Important:** the folder reorganization is packaged locally but has not yet been applied to the remote PR #55 branch. The current PR source is the root-oriented GitHub archive above plus the Health Check correction. Do not confuse the local reorganization ZIP with an exact copy of the remote branch.

## Remaining acceptance gates
1. Apply the reorganized source tree to the existing PR #55 branch in one coherent forward update, then run exact-head CI/Chromium acceptance on that tree.
2. Human balance/enjoyment playtesting for Food Foundry, Spark Palace and DUO.
3. Physical phone/tablet checks for touch, keyboard, screen-reader names, focus, contrast, zoom, reduced motion and responsive layouts.
4. DUO two-independent-device relay, reconnect and adverse-network testing.
5. Owner-controlled backup/restore with representative populated records and real profile/device data. Never clear or modify visitor data as a shortcut.
6. Measure cold-load transfer/parse, app-open timing, memory/canvas sizes and repeated open/close cleanup on low-end and modern physical devices. CI timing is not a field benchmark.
7. Owner-side production custom-domain verification of HTML, assets, root/nested workers, caching and response headers.

## Safeguards
- Keep PR #55 as the sole candidate. Do not merge PR #53/#54 separately.
- Do not merge #55 into `main` until exact-head acceptance and applicable human/device/owner gates are complete.
- Preserve Git history, tags, stable identifiers, aliases, visitor data, saved projects, exports, adapters and storage namespaces.
- Distinguish implemented, committed, pushed, CI-verified, human-accepted, merged and deployed states.
