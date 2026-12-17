# Homepage visual preservation baseline

**Reference source:** verified v0.1.628 archive, `index.html`
**Reference SHA-256:** `4f5b6c3417d4cbf727e466179c3b735d5a79688edc6d617c4347373394d39f13`
**Public path:** `https://stelioswinters.com/curioid/`
**Live comparator observed 11 December 2026:** root website marker `v0.1.625`; the recovered archive remains a separate v0.1.628 source candidate.
**Capture status:** paired source/preview screenshots were captured by exact-head Actions run `48783337484` on 11 December 2026. Source side: protected `main@4fb229efa31144272f51c03135b5de3475507421` (`v0.1.625`). Preview side: exact 2.0 build from `462396ce142c497021dfabc31b82ea162d4812c0`. All eight captures returned HTTP 200 and have no horizontal overflow. The direct custom-domain probe still returns HTTP 403 to CI. Human visual review and pixel-level comparison remain pending.


**Current status — 17 December 2026:** The four-viewport source/preview capture stage passed in both exact-head 76-step workflows on `4e84abb4`. This confirms automated capture and geometry/overflow assertions, not a human visual sign-off or pixel-equivalence claim. Manual review at desktop, laptop, tablet and phone widths remains open, as does owner-side confirmation of live custom-domain delivery. Older measurements and source SHAs below are historical reference points. See [completion status](../COMPLETION-STATUS.md).

## Visual characteristics to preserve

- Near-black canvas (`#101014`) and dark raised surfaces.
- Acid-lime identity (`#d6ff69`) used for emphasis, icons, controls and focused states.
- Recognizable CURIOID eye mark and compact wordmark.
- Fixed desktop collection sidebar, compact top bar, restrained borders and rounded small controls.
- Large expressive hero with the title “Small experiments. Strange results.”, followed by the assurance line and short project description. The hero is typographic and intentionally has no invented orbital illustration.
- Monospaced micro-labels and small uppercase section markers, contrasted with a large editorial hero title.
- Discovery-led flow with featured items, user intent cards, time-based starters, connected creative workshops, five Strange Discoveries story worlds, the primary catalogue and personal utilities.

## Recovered original homepage sequence

1. Sidebar brand, project search, collection navigation and personal tools.
2. Compact top bar with collection count, view preferences, sound/motion controls, notifications, update notice and version marker.
3. Hero and no-download/no-account assurance.
4. Featured quickstart carousel.
5. Intent-based discovery cards.
6. Time picks.
7. Connected creative workshops.
8. Five Strange Discoveries story worlds.
9. Main catalogue, search and project controls.
10. Favorites, recent items, toolbox, settings, backup and Health Check access.

The 2.0 foundation preserves these discovery families and routes to the original edition for personal features whose storage ownership has not yet been migrated. It does not imitate persistent saved states or expose fake controls.

## Responsive targets

| Viewport | Reference capture required | 2.0 layout target |
|---|---|---|
| Desktop, 1440 × 900 | Protected main and 2.0 preview captured | Sidebar 326px on both; hero 150px source / 155px preview; featured starts y=285 / y=293; source 6 cards, 2.0 shows 4 |
| Laptop, 1280 × 800 | Protected main and 2.0 preview captured | Sidebar 326px on both; hero 164px source / 155px preview; featured starts y=299 / y=293; 2.0 shows 4 |
| Tablet, 820 × 1180 | Protected main and 2.0 preview captured | Source sidebar slides off-canvas; 2.0 uses compact horizontal nav; 2.0 shows 2 cards |
| Phone, 390 × 844 | Protected main and 2.0 preview captured | Source sidebar slides off-canvas; 2.0 uses compact horizontal nav; 2.0 shows 1 card |

## Recovered source stylesheets

Relevant original inline style blocks were extracted from the v0.1.628 HTML into the local working reference directory while the source HTML remains in the verified archive:

- `reference/original-style-0.css`: base palette, shell/sidebar, top bar, hero and discovery rules.
- `reference/original-style-13.css`: additional home sections and visual styles.
- `reference/original-style-15.css`: hero and preference presentation refinements.
- `reference/original-style-17.css`: time-pick styling.
- `reference/original-style-18.css`: featured card artwork variants.

These are source inspection aids, not yet committed application assets. The rebuild currently uses a smaller, focused CSS system based on the recovered identity rather than copying all legacy selectors.

## Remaining visual acceptance

- The paired screenshot set is available in Actions artifact `16520593899`: `https://github.com/stelioswinters/curioid/actions/runs/48783337484/artifacts/16520593899`. It contains four protected-main screenshots, four 2.0 preview screenshots and `summary.json`.
- Automated capture confirms HTTP 200, no horizontal overflow and the expected 2.0 visible-card counts at all sizes. The desktop sidebar now matches the protected source at 326px. Hero and featured-section vertical positions are within 5 to 8px of the source at desktop and laptop.
- Full-page document heights differ because 2.0 presents additional discovery sections and a more complete catalogue. This is a content-density distinction, not a viewport overflow issue.
- Human visual review of typography, spacing, artwork quality, card readability, content density and mobile flow remains required. The workflow deliberately reports `pixelComparisonPerformed=false`; do not claim pixel-perfect equivalence or final visual acceptance from geometry checks alone.
- The direct custom-domain probe returns HTTP 403 to GitHub Actions. The paired source uses exact protected `main` commit `4fb229e` locally, whose page marker is `v0.1.625`. The recovered v0.1.628 archive remains a distinct, fuller source/content reference.


### Featured preview text treatment

The 2.0 featured thumbnails keep the title in a separate caption and place a readable three-line project description inside the artwork on a dark translucent backing. The description is visible without hover so touch users and keyboard users get the same information. The carousel itself does not autoplay. This implements the enlarged-thumbnail/readable-word requirement without baking copy into images.


## Featured card readability

Descriptions remain visible inside the enlarged featured thumbnails on desktop and touch layouts. The carousel advances by fixed groups of four, with no autoplay. Tablet and phone reduce the number of simultaneously visible cards without changing group membership.


## Automated four-viewport capture

The foundation CI workflow builds the static 2.0 preview and checks out protected `main` at exact commit `4fb229efa31144272f51c03135b5de3475507421` as a read-only visual baseline. It serves that snapshot and the 2.0 preview under the same `/curioid/` path, then runs `npm run capture:visual` using Playwright 1.65.2. It also probes the custom-domain URL separately because direct browser access from CI returned HTTP 403. The action artifact includes full-page paired PNGs and `summary.json` with page bounds, horizontal-overflow status, hero/sidebar/featured geometry, HTTP status and capture errors.

The script also checks that the 2.0 preview shows four featured cards on desktop/laptop, two on tablet and one on phone; that next/previous advances between the two groups; that the Games filter returns 11 items; and that searching for Espen Pro returns one item. A protected-main snapshot capture failure fails the workflow and is recorded; no fabricated reference is substituted. The first successful preview-only run recorded all four preview screenshots and its live-site probe but did not yet have a source pair. The new workflow is designed to produce the paired snapshot/preview artifact.

The source ZIP and current production source snapshot are intentionally distinguished: v0.1.628 is the verified recovered design/content reference, while the exact `main` source snapshot captured in CI is v0.1.625. The custom-domain request from CI returned HTTP 403; the checked-out main snapshot is used for paired captures because its version marker matches the public page marker recorded during recovery. The differences must be recorded rather than treated as the same build.


## Latest measured homepage alignment pass

Exact-head run `48783337484` passed on commit `462396ce142c497021dfabc31b82ea162d4812c0`. The 2.0 desktop/laptop shell now uses the same 326px sidebar as the protected source. The desktop hero is 155px high compared with 150px in the source; the featured window begins at y=293 compared with y=285. At 1280px the 2.0 hero is 155px compared with 164px in the source, and the featured window begins at y=293 compared with y=299. The remaining small offsets are intentional tolerance pending manual review. The featured turn remains 4/4/2/1 visible cards across desktop, laptop, tablet and phone. Carousel next/previous, Games filtering and the cleared-filter Espen Pro search all passed in Chromium 159.0.8154.6.
