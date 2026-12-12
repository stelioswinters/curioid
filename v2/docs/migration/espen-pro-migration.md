# Espen Pro 2.0 migration plan

Status: project-format and local-media foundation implemented; editor UI migration not started.
Legacy reference: v0.1.625 rollback snapshot `4fb229efa31144272f51c03135b5de3475507421`.
Current legacy source files:

- `espen-pro.html`
- `apps/video/espen-pro-app.js`
- `apps/video/espen-pro-engine.js`
- `apps/video/espen-pro.css`

## Product and source contract

Espen Pro remains a standalone, local-first video and motion editor. Its original 2.0 primary category is Creative Workspaces, with Digital Art cross-discovery. Screen and webcam capture require a first-party top-level browsing context. Do not mount the capture app inside an iframe.

The legacy editor is a canvas-rendered multi-track timeline with media, audio, caption and overlay tracks. Its source contains 61 motion effect IDs, per-clip keyframes and interpolation, import, clip manipulation, undo/redo, screen/webcam capture, and export controls.

The legacy JSON interchange contract is `app: "Espen Pro"`, versions 3 and 4. Both are accepted by the 2.0 importer and normalized to version 4 for interchange. Current safe bounds retained by the adapter:

- 2 MiB maximum project JSON.
- 256 clips maximum.
- 60-minute maximum timeline.
- Canvas width 320 to 3840, height 240 to 3840, and 14,745,600 maximum pixels.
- 64 keyframes maximum per clip.
- 256 MiB maximum per locally attached media file.
- Track/kind compatibility, timing, unique identifiers, effect IDs, and keyframe times are validated before storage.

Legacy project JSON does not contain media bytes. It retains media names and source identifiers for relinking. New 2.0 projects store their JSON metadata in the `espen-pro/projects` owner namespace and binary media in the `espen-pro/media` OPFS namespace when supported. Media is content-addressed and SHA-256 verified on read. No media upload, cloud sync, account, or remote processing is introduced.

Legacy exports remain JSON-only. Exporting a v2 project to legacy format marks media as requiring explicit relinking because the legacy format cannot embed local binary assets. MP4 export is not established by the recovered source. The verified legacy video path is real-time canvas capture via MediaRecorder and capability-selected WebM formats. WAV, SRT and PNG output exist in the original implementation and require browser acceptance when migrated.

## Implemented in this batch

- `src/experiences/espen-pro-project.ts` defines the standalone Espen Pro manifest and project/media storage contracts.
- Legacy v3/v4 JSON import is normalized, with the original source version retained in the 2.0 envelope.
- The adapter validates all 61 original effects, clip types, timing, keyframes, canvas limits, project size and media source identifiers.
- New project records are versioned and app-owned. Saves use compare-and-put revision protection.
- Local media attachments require an explicit Blob/File, enforce the type and size expected by the project, write through the OPFS BinaryAssetStore, and are read back through the SHA-256-verified reference.
- Legacy JSON export preserves the editor project fields and marks external media for relinking.
- `scripts/verify-espen-pro-project.mjs` uses synthetic project and media fixtures only. It is included in the standard `npm run check` chain as `check:espen-pro`.
- The registry deliberately has no `v2Path` for Espen Pro yet. The homepage continues to launch the original direct page until a functional top-level editor page and its browser acceptance exist.

## Next implementation batches

1. Build the first-party top-level `/curioid/apps/espen-pro/` page and mount it through ExperienceHost. Do not put capture inside an iframe. Add supported-browser capability reporting and an explicit fallback when OPFS, AudioContext, MediaRecorder or the selected MIME type is unavailable.
2. Port the editor as an isolated app bundle. Preserve the 61 motion effects, multi-track timing, trim/split/ripple operations, keyframes, undo/redo, captions, audio mixing, color/frame settings and local import behavior. Keep the existing visual identity recognizably close to the legacy editor while improving touch and mobile ergonomics.
3. Integrate the project service for list/create/open/save/export. Add explicit media relink selection, missing-source indicators, media replacement and project recovery. Keep every write under the Espen Pro owner.
4. Add synthetic video, audio and image fixtures and Chromium acceptance for project v3/v4 import, project v2 persistence, relink, reload, keyframe interpolation, undo/redo, local media restoration, WebM export, WAV export, SRT export and PNG still export.
5. Exercise cold/warm loading, low-memory behavior, timeline playback under load, repeated open/close resource disposal, large projects and media files. Verify screen/camera permission prompts and stop all capture streams during cleanup.
6. Only after feature, storage and browser parity is accepted should the registry gain `v2Path: "apps/espen-pro/"`. Retain `espen-pro.html` as a stable compatibility route and keep the original assets unchanged through the rollback window.

## Explicit non-goals and release gates

- Do not claim MP4 encoding without adding and testing a real MP4 encoder.
- Do not silently upload local media or introduce account/cloud requirements.
- Do not delete the original HTML, app script, engine or stylesheet while migrating.
- Do not migrate or read visitor projects. All automated migration tests use synthetic fixtures.
- A passing format test does not mean the editor is feature complete, browser accepted, human accepted, merged or deployed.
