# ADR-0004: First-party app lifecycle and resource ownership

- **Status:** Accepted for the foundation contract
- **Date:** 11 December 2026
- **Scope:** First-party app mounting, pause/resume/save, duplicate prevention and cleanup

## Decision

A first-party experience is mounted through the Core `ExperienceHost` and receives a typed `ExperienceContext`. Each mounted app has a stable ID, an explicit presentation, an abort signal and a cleanup registration function. The host blocks duplicate mounts of one experience, exposes pause/resume/save where implemented, and disposes resources when the app closes.

Each app remains the sole owner of its saved records. Its manifest must identify that owner and a namespaced schema contract. Cross-app sharing is by a reference or explicit import/export, not by creating another write owner.

Cleanup callbacks run in reverse registration order after the app's own `dispose` hook. Disposal is idempotent. A failed mount aborts its context, disposes any partially created resources and releases its app slot.

## Security boundary

The host is a lifecycle and ownership boundary, not a JavaScript security sandbox. First-party modules execute in the same origin and can access shared page capabilities. Untrusted extensions need a separate sandbox, a narrow message protocol and explicit permissions.

## Foundation evidence

`src/lib/app-host.ts` implements the lifecycle contract. `scripts/verify-app-host.mjs` verifies manifest identity/storage ownership, duplicate mount prevention, pause/resume/save, abort signalling, reverse cleanup order, idempotent disposal and failed-mount recovery.

The host does not yet mount a migrated production experience. It is the integration boundary for the first app pilots in the next phase.
