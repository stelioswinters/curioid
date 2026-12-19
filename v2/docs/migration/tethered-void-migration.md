# Tethered Void 2.0 migration

## Source preservation

- Original upload: `tethered void.html`.
- Source branch: `main`.
- Source commit: `c1b8472720c0a273bb653736e512d1b423d05efa`.
- Original source Git blob: `934715bedfa52b714da576db29a5a9295aa167b7`.
- Original source size: 72,534 bytes.
- The v2 game asset is preserved at `v2/public/games/tethered-void.html`. The user may remove the temporary root upload after this copy is committed.

## Game design and preserved mechanics

Tethered Void remains a self-contained, pixel-art grappling platformer. The migration preserves its seeded procedural depths, shifting world laws, phase/echo pulse, rope physics, grapple target selection, fragile floor behavior, air-jump unlock, collectible echoes, synthesized ambience and sound effects.

No external assets or runtime network requests are needed. The game has no project or progress persistence in its source, so no user data is migrated or stored.

## CURIOID 2.0 integration

- New first-party route: `/curioid/apps/tethered-void/`.
- Shared CURIOID game frame and catalogue route.
- Added a featured entry and a new four-card carousel turn.
- Responsive touch controls support movement, tether reel/slack, jump, phase and pause.
- Touchscreen grappling uses pointer capture and direct tap/hold targeting on the canvas.
- Audio can be muted or restored in-game.
- The canvas now has a descriptive accessible label, touch actions expose pressed state, focus states are visible, and the title animation respects reduced-motion preference.
- All em dashes from the original upload have been removed.

## Acceptance

The imported-game contract suite now checks the fifth catalogue item, page route, self-contained source, no em dashes, touch control markup and sound controls.

The Chromium suite checks route loading, start, pause/resume, audio mute/unmute, coarse-pointer detection, touch-control press/release, and touch grappling. The original four imported-game interaction tests remain unchanged.

This is a new static game experience. It does not change production hosting, visitor storage, user data or the production branch.
