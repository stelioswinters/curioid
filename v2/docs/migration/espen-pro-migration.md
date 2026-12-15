# Espen Pro 2.1 route, editor and project persistence

## 2.1 route and compatibility

- Canonical 2.1 route: `/curioid/apps/espen-pro/`.
- The canonical experience registry maps stable ID `espen-pro` to
  `apps/espen-pro/`.
- The original `/curioid/espen-pro.html` URL remains available as a
  compatibility route.
- Espen Pro runs as a top-level page. Screen and camera capture must not be
  moved into an iframe.
- The app retains the original editor engine and UI; the 2.1 adapter owns
  lifecycle and CURIOID project persistence.

## Editor and media behavior

- The legacy editor supports a multi-track timeline, animated titles,
  captions, video/audio/image import, screen recording, audio and WebM export,
  SRT export, PNG still export, and JSON project save/open/relink flows.
- The 2.1 browser acceptance verifies bounded magnetic timeline snapping,
  lane-scoped ripple behavior, overlay text timing and SHA-384 integrity pins
  for the editor and engine assets.
- The fixture-based media test verifies finite-duration video import,
  timeline placement, playback, pause stability, split source-offset
  continuity and right-edge trimming.
- A saved project is reopened after a full page reload. The test verifies
  IndexedDB metadata, a shared OPFS source asset, exact media bytes and the
  restored split segments.
- Legacy JSON import remains supported. Because JSON does not embed binary
  media, imported projects can request relinking by original filename.

## Local project persistence

- Structured project metadata uses the `espen-pro/projects` owner namespace.
- Media binaries use `espen-pro/media` in OPFS with SHA-256 verification.
- Save is explicit; media is not copied unless the visitor chooses Save in
  CURIOID.
- Save uses revision-checked compare-and-put and reports conflicts instead
  of overwriting newer edits.
- Open restores project metadata and reattaches verified local media files
  by their original names/source IDs.
- Missing or corrupt OPFS files remain relinkable. A failed open does not
  delete existing project records.
- Legacy JSON export remains v4 and marks external source media for relink.

## Exact-head automated status

The 15 December 2026 candidate head `4da5c087ccff1abe0391847e5517a96a72ee8f31`
passed both exact-head GitHub workflows:

- Push: https://github.com/stelioswinters/curioid/actions/runs/49482029671
- Pull request: https://github.com/stelioswinters/curioid/actions/runs/49482032735

Both runs include Espen Pro project-storage acceptance and the dedicated
top-level editor persistence test. The roadmap cleanup creates a new commit,
so these links verify the parent baseline, not a later commit.

## Remaining acceptance

- Implemented 15 December 2026: Espen-generated screen recordings use
  measured capture elapsed time and video exports use the exact timeline
  duration. A bounded EBML update adds or replaces Info/Duration, preserves
  finite Segment sizes and the 8-byte unknown-size Segment marker, and leaves
  media payload bytes unchanged. Chromium fixtures cover finite and unknown
  Segment layouts. The matching loader SHA-384 pin is updated.
- Full exact-head workflow/browser acceptance is still required for this
  change. External third-party WebM files that arrive without duration
  metadata still follow the conservative import fallback and need a separate
  user-safe duration/recovery workflow.
- Complete editor feature/export parity against the protected original source.
- Test screen and webcam permissions, capture, codec support and export on
  physical supported browsers/devices.
- Document unsupported device/browser combinations instead of silently
  treating them as passed.

Automated route and project persistence are implemented and exact-head
verified on the baseline above. Full legacy media parity and physical-device
acceptance remain open.
