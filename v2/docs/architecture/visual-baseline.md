# Homepage visual preservation baseline

**Reference source:** verified v0.1.628 archive, `index.html`
**Reference SHA-256:** `4f5b6c3417d4cbf727e466179c3b735d5a79688edc6d617c4347373394d39f13`
**Public path:** `https://stelioswinters.com/curioid/`
**Live comparator observed 11 December 2026:** root website marker `v0.1.625`; the recovered archive remains a separate v0.1.628 source candidate.
**Capture status:** source/DOM/CSS reference recovered; automated paired screenshots are now part of CI. Review artifacts from the exact tested head before declaring visual acceptance.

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
| Desktop, 1440 × 900 | Pending | Sidebar + main content; four featured cards in a turn |
| Laptop, 1280 × 800 | Pending | Sidebar + main content; four featured cards in a turn |
| Tablet, 820 × 1180 | Pending | Compact navigation; two featured cards visible, four-item turn remains swipeable |
| Phone, 390 × 844 | Pending | Horizontal category nav; one readable featured card visible, four-item turn remains swipeable |

## Recovered source stylesheets

Relevant original inline style blocks were extracted from the v0.1.628 HTML into the local working reference directory while the source HTML remains in the verified archive:

- `reference/original-style-0.css`: base palette, shell/sidebar, top bar, hero and discovery rules.
- `reference/original-style-13.css`: additional home sections and visual styles.
- `reference/original-style-15.css`: hero and preference presentation refinements.
- `reference/original-style-17.css`: time-pick styling.
- `reference/original-style-18.css`: featured card artwork variants.

These are source inspection aids, not yet committed application assets. The rebuild currently uses a smaller, focused CSS system based on the recovered identity rather than copying all legacy selectors.

## Remaining visual acceptance

- Capture the original live homepage at all four viewports above.
- Capture the 2.0 preview at the same dimensions and compare major section placement, typography, spacing, card proportions, artwork, contrast, sidebar and mobile flow.
- Record any intentional differences, particularly the new four-card-per-turn carousel and six-category taxonomy.
- Do not claim visual acceptance until screenshots have been compared.


### Featured preview text treatment

The 2.0 featured thumbnails keep the title in a separate caption and place a readable three-line project description inside the artwork on a dark translucent backing. The description is visible without hover so touch users and keyboard users get the same information. The carousel itself does not autoplay. This implements the enlarged-thumbnail/readable-word requirement without baking copy into images.


## Featured card readability

Descriptions remain visible inside the enlarged featured thumbnails on desktop and touch layouts. The carousel advances by fixed groups of four, with no autoplay. Tablet and phone reduce the number of simultaneously visible cards without changing group membership.


## Automated four-viewport capture

The foundation CI workflow now builds the static 2.0 preview, starts it at `/curioid/`, and runs `npm run capture:visual` using Playwright 1.65.2. It captures the current public page and exact-head 2.0 preview at all four dimensions in the table above. The action artifact includes full-page paired PNGs and `summary.json` with page bounds, horizontal-overflow status, hero/sidebar/featured geometry, HTTP status and capture errors.

The script also checks that the 2.0 preview shows four featured cards on desktop/laptop, two on tablet and one on phone; that next/previous advances between the two groups; that the Games filter returns 11 items; and that searching for Espen Pro returns one item. A source-site capture failure is reported rather than silently replaced. The 2.0 capture still runs and is uploaded, but paired visual acceptance remains pending until all source/preview pairs are available and reviewed.

The source ZIP and current live site are intentionally distinguished: v0.1.628 is the verified recovered design/content reference, while the public page seen at the time of this capture-workflow design reported v0.1.625. The differences must be recorded rather than treated as the same build.
