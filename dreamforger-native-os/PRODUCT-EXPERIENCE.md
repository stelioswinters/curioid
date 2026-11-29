# DREAMFORGER — Product experience

## The idea: one workspace across operating systems

The desktop should feel native and familiar, but its differentiator is that applications, files and creative projects behave as one continuous workspace. The user should not need to understand Wine prefixes, VM disks, Flatpak remotes or file portal details to get work done. Advanced users can inspect and override those decisions.

## Signature experiences

### 1. Worlds
A World is a saved workspace containing app windows, project context, files, virtual desktops and optional runtime state. Examples: Studio, Everyday, Development, Media, Research. Worlds restore layout and project references, not opaque process memory. Each app must opt in to safe session restore.

### 2. Universal App Centre
Search once. The catalogue understands Linux, Windows, macOS-experimental, web and remote companion apps. Every result shows publisher, source, architecture, backend, compatibility evidence, permissions, storage footprint and update channel. "Install" resolves to the best verified backend; the user can inspect or override the choice.

### 3. Universal Open
Files have one action: Open. DREAMFORGER identifies format, installed handlers, safe preview options and compatibility. It can open locally, in a sandbox, in a VM, in a CURIOID project, or on a paired Mac/Windows companion. Never silently upload files to a cloud service or remote computer.

### 4. Continuity Fabric
CURIOID projects and native apps exchange typed artifacts through a versioned protocol. A design opened in a creative app can be sent to a different tool while preserving the original and its provenance. Users can inspect the handoff and undo or return to the source. Keep CURIOID's existing project IDs and Exchange schemas.

### 5. Adaptive workspace
Support keyboard, mouse, touch, controller and assistive input without separate app ecosystems. Window layouts adapt to screen size, but do not hide capabilities. Provide a focused mode, command palette, spatial workspace overview and classic desktop layout.

### 6. Explainable compatibility
Each app has a clear label: Native, Verified, Mostly works, Partial, Experimental, Blocked or Unknown. Show tested app version, OS build, GPU, runtime and known issues. Never turn an untested app into a green compatibility badge.

### 7. Recovery as a first-class feature
Every system update has a known previous bootable image. Every app/runtime has a repair path. Every user-data mutation has a clear undo/backup strategy. A broken experimental runtime must not destabilize the base OS.

## Design rules

- Fast before flashy; animation respects reduced-motion and battery modes.
- No ads, dark patterns, telemetry by default or mandatory cloud login.
- User data belongs to the user; export is always possible.
- Clear permission prompts at the point of use.
- The advanced terminal is real, powerful and not artificially crippled.
- Privilege elevation is explicit and auditable, never smuggled through a launcher.
- Prefer open formats and documented APIs.
- Cross-platform compatibility is measured, not marketed as magic.
