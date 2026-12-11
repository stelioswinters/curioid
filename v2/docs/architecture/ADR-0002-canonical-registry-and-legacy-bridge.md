# ADR-0002: Canonical registry and legacy launch bridge

- **Status:** Accepted
- **Date:** 11 December 2026
- **Scope:** Six discovery categories, 49 primary experiences, 15 nested modes and existing direct routes

Maintain one primary registry for all 49 experiences and a separate child registry for 15 workspace modes. Preserve every legacy ID, hash route and standalone document. A primary experience appears once; cross-discovery is metadata, not a second app or data owner.

Use the six approved categories: Stories, Web Experiments, Games, Digital Art, Listen and Creative Workspaces. Category placement never changes storage ownership or an app's stable ID.

The reconciled category counts are Stories 5, Web Experiments 7, Games 11, Digital Art 12, Listen 4 and Creative Workspaces 10. The four named parent studios Color Lab, Composition Studio, Image Lab and Vector Workshop are primarily Digital Art and cross-listed in Creative Workspaces. Chroma Loom is primarily Digital Art and cross-discoverable in Games. Espen Pro is primarily Creative Workspaces and cross-discoverable in Digital Art. Pendulum Choir is primarily Web Experiments and cross-discoverable in Listen.

Doors98 remains the only full desktop host. Sandbox remains its hosted builder. Nested modes keep their own direct aliases and parent studio selector. Espen Pro and THROAT retain their dedicated top-level documents.

Until an experience passes its 2.0 migration acceptance, the catalogue labels it as an original-edition launch. The legacy bridge is compatibility, not evidence that the app has been ported.
