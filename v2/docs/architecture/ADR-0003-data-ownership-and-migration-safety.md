# ADR-0003: Preserve data ownership during app migration

- **Status:** Accepted
- **Date:** 11 December 2026
- **Scope:** Existing saved projects, browser storage, imports and cross-app references

## Decision

An app remains the sole owner of its saved records during the initial 2.0 migration. The shell and registry may index app metadata but must not copy, rewrite or claim ownership of app project payloads.

Before any app data is moved, its manifest must identify:
- Stable app ID and storage namespace.
- Record type and schema version.
- Read/write owner and import/export envelope.
- Legacy migration adapter and compatibility aliases.
- Backup and restore participation.
- Cross-app references, with references preferred over duplicated payloads.

## Safety requirements

- No migration runs against a visitor's only copy of local data.
- Migration tests use copied synthetic profiles and populated fixtures.
- A pre-migration safety backup is required before a real-profile restore/import operation.
- Malformed or unreadable data stays intact and is reported; it is never replaced with an empty default.
- A migration is complete only after export, import, reload, restart, backup and restore checks demonstrate parity.

## First-batch implementation boundary

This foundation adds the contract types and preserves the 49+15 catalogue identities. It does not access or modify browser storage, app saves, service workers or production visitor data.
