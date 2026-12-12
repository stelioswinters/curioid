# Espen Pro 2.0 editor route and project persistence

## Video import, playback, timeline editing and media recovery

- The editor browser suite uses a small checked-in VP8 WebM fixture with finite duration metadata. No network request or CI-side media encoder is required.
- Acceptance requires decoded video dimensions and duration-based placement on the timeline, actual playback and pause stability, split source-offset continuity and right-edge trimming.
- The same two split segments are saved through the CURIOID project flow. The browser test checks the Espen Pro IndexedDB owner namespace, one shared OPFS source asset, exact media bytes, page reload and successful project reopen with both segments restored.
- A separate legacy JSON pass confirms the media-free interchange format asks for relinking and that filename-based relinking reconnects the original video source to both segments.
- A separate edge case was identified: Chromium MediaRecorder WebM output can lack duration metadata, which currently triggers Espen Pro's 10-second fallback when that recording is re-imported. This does not invalidate finite-duration video import, but accurate duration recovery or export metadata repair remains open.
- These are Chromium checks using a local video fixture. They do not prove physical-device codec support, camera or screen permission acceptance, complete legacy feature parity or production readiness.


## Source preservation

- Original top-level source remains at `espen-pro.html`.
- Original engine, editor script and stylesheet remain unchanged at `apps/video/espen-pro-engine.js`, `apps/video/espen-pro-app.js` and `apps/video/espen-pro.css`.
- An isolated 2.0 bundle is copied into `v2/public/espen-pro/`. It does not replace the legacy route or modify the original source.
- The copied app exposes a narrow editor lifecycle and project adapter. Editing operations remain in the original editor's timeline and owned state.

## First-party top-level route

- New direct route: `/curioid/apps/espen-pro/`.
- Uses `ExperienceHost` with the `espen-pro` manifest and standalone presentation.
- Runs as a top-level page with a defensive frame-context check. Screen and webcam capture are never nested in an iframe.
- Adds explicit New, Open and Save in CURIOID controls.
- Preserves legacy JSON Open, Save, Relink and original video/audio/image import and export controls.
- Page visibility pauses the editor. Closing the page disposes capture streams, media URLs and audio resources.

## Local project persistence

- Structured project metadata uses `espen-pro/projects` in the CURIOID 2.0 IndexedDB owner store.
- Media binaries use `espen-pro/media` in OPFS with SHA-256 verification.
- Save is explicit. Media is not silently copied unless the visitor presses Save in CURIOID.
- Save uses revision-checked compare-and-put and reports conflicts instead of overwriting newer edits.
- Open restores project metadata and reattaches verified local media files by their original names/source IDs.
- Missing or corrupt OPFS files remain relinkable. Existing saved project records are never deleted on a failed open.
- Legacy JSON export remains v4 and marks external source media for relink, because binary media is not embedded in that interchange file.

## Current acceptance status

The dedicated Chromium route test checks top-level context, editor launch, synthetic local image import, IndexedDB project save, OPFS attachment, reload, local project picker, project open and media restoration, New project, and mobile overflow.

This is the first editor integration slice. It does not yet prove screen/camera permission flows or every media codec/export path on physical browsers. The catalogue still launches the original top-level `espen-pro.html`. The 2.0 `v2Path` remains intentionally unset until complete editor feature and browser parity is demonstrated.
