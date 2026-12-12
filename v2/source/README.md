# DUO Online Pilot source bundle

The first DUO 2.0 online pilot is distributed as a deterministic, SHA-256-verified source bundle. The six `duo-online-pilot-source.partNN` files are sequential base64 text segments of one gzip-compressed JSON source manifest.

From the `v2` project directory, `npm run check`, `npm run build`, and `npm run dev` restore the nine source files before running their normal commands. The restore script validates the compressed archive hash before writing and rejects paths outside the `v2` workspace.

Expected compressed archive SHA-256:

`2011fb38f5e17098099fe7d4a813785dd363c881dc56c8e5833c584119ec3ac4`

The restored files are normal editable TypeScript, Astro, and JavaScript sources in the working tree. The original root-level DUO app and multiplayer files are not changed. The new route is a separate 1v1 pilot and does not replace the full legacy DUO collection.
