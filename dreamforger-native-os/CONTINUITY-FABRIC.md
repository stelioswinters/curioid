# Continuity Fabric — native and CURIOID integration

## Purpose

Continuity Fabric is the user-visible workflow layer for moving projects and files among CURIOID, native Linux apps, Windows compatibility apps, VMs and paired devices. It is not a new global message bus and must not replace CURIOID Kernel/Connect/Exchange.

## Artifact envelope

Every handoff has:
- protocol version and unique transfer ID
- stable CURIOID project ID when applicable
- artifact type and schema version
- source app ID and destination app ID
- content hash, byte size and MIME type
- provenance and creation time
- explicit user action/consent
- opaque scoped file handle, not a raw host path
- optional return-to-source relationship

## Workflow

1. Source app exports a typed artifact.
2. Continuity validates schema, size, MIME, hash and destination capability.
3. User chooses a destination and sees what will be shared.
4. Destination receives a scoped, expiring handle.
5. Destination reports accepted/opened/failed; source remains unchanged.
6. User can reopen the handoff history and return to the source artifact.

## Conflict handling

Never overwrite silently. Offer keep both, replace with explicit confirmation, merge only when the artifact schema defines a safe merge, or cancel. Preserve originals by default.

## Native bridge methods

The v1 bridge is intentionally narrow: capabilities, health, registered app listing/opening, user-mediated file open/save, project import/export and notifications. It has no generic shell execution method. Host services are loopback-only, paired, origin-allowlisted and authenticated; privileged operations go through PolicyKit.

## Future extensions

- Live collaboration over typed project operations.
- Shared clipboard with explicit cross-device opt-in.
- Remote companion app windows over authenticated transport.
- App-to-app pipelines with inspectable steps and undo.
- Local semantic search across user-approved folders, indexed on-device and excluded from cloud by default.
