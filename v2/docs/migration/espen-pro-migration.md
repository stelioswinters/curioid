# Espen Pro 2.1 route, editor and project persistence

**Current acceptance checkpoint:** code head `4e84abb4c9ec0ae1a0cb86b0531000bb651db761`; both exact-head full workflows passed 76/76 on 17 December 2026. See [canonical completion status](../COMPLETION-STATUS.md).

## 2.1 route and compatibility

- Canonical 2.1 route: `/curioid/apps/espen-pro/`.
- The canonical experience registry maps stable ID `espen-pro` to `apps/espen-pro/`.
- The original `/curioid/espen-pro.html` URL remains available as a compatibility route.
- Espen Pro runs as a top-level page. Screen and camera capture must not be moved into an iframe.
- The original editor engine and UI remain the rendering/editing implementation; the 2.1 adapter owns lifecycle and CURIOID project persistence.

## Editor and media behavior already covered

- Multi-track timeline, animated titles, captions, video/audio/image import, screen recording, audio and WebM export, SRT export, PNG still export, JSON project save/open/relink flows.
- Bounded magnetic timeline snapping, lane-scoped ripple behavior, overlay text timing and SHA-384 integrity pins for the editor and engine assets.
- Fixture-based media import, timeline placement, playback, pause stability, split source-offset continuity and right-edge trimming.
- Project reopen after full page reload with IndexedDB metadata, shared OPFS source asset, exact media bytes and restored split segments.
- Legacy JSON import remains supported. Because JSON does not embed binary media, imported projects can request relinking by original filename.
- Capture duration handling uses measured elapsed time for screen recordings and timeline duration for video export. Bounded EBML Info/Duration updates preserve finite Segment sizes, the eight-byte unknown-size Segment marker and media payload bytes.
- Projects use the `espen-pro/projects` owner namespace. Binary assets use `espen-pro/media` in content-addressed OPFS with SHA-256 verification. Save is explicit and revision-checked; conflicting edits are reported rather than silently overwritten.
- Project validation rejects a linked clip when its OPFS reference is missing, its MIME type is incompatible with the clip kind, its stored filename is path-like, or its referenced asset size is zero. Regression cases cover all four corrupt states. Missing/corrupt media remains relinkable; existing project records are not deleted by a failed open.
- The full exact-head editor and project browser suites passed in both current workflows.

## Exact-head evidence

- Push: https://github.com/stelioswinters/curioid/actions/runs/50087029179
- Pull request: https://github.com/stelioswinters/curioid/actions/runs/50087045884
- Both tested code head `4e84abb4c9ec0ae1a0cb86b0531000bb651db761` and passed 76/76 steps.

## Remaining acceptance

- Compare the complete editor, media and export behavior against the protected original and close only demonstrated parity gaps. Do not duplicate the already accepted editor and project persistence journeys.
- Test screen and webcam permission prompts, capture, codec support and export on physical supported browsers/devices.
- Verify external third-party WebM files without duration metadata through the explicit 0.25–3600 second manual-duration path; cancellation or invalid input must skip the file without rewriting its source Blob.
- Document unsupported device/browser combinations instead of silently treating them as passed.

Automated route, editor, project persistence and current linked-asset integrity acceptance are green on the recorded code head. Full original-feature parity and physical-device acceptance remain open.
