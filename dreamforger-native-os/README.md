# DREAMFORGER Native OS

DREAMFORGER is moving from a browser-only creative desktop to a bootable, installable operating-system distribution. This project is intentionally separate from the public static CURIOID website.

## First platform baseline

- Linux kernel and Fedora userspace.
- Fedora Kinoite / KDE Plasma Wayland as the first prototype base.
- KWin owns windows, workspaces and composition; DREAMFORGER supplies the coherent desktop shell.
- Flatpak/Flathub for desktop applications; native system packages for OS components; Toolbx/Distrobox for developer environments.
- Wine/Bottles/Proton for Windows compatibility, with QEMU/KVM + libvirt as a real Windows guest fallback.
- Darling as an explicitly experimental macOS compatibility backend. Real macOS virtualisation is only considered on supported Apple-branded hardware and within applicable Apple licence terms.
- CURIOID stays the creative ecosystem and companion web client, connected through a versioned, allowlisted native bridge.

## Project files

- ARCHITECTURE.md: system stack and compatibility design.
- PRODUCT-EXPERIENCE.md: signature DREAMFORGER workflows and interaction principles.
- ROADMAP.md: milestones and acceptance gates.
- APP-COMPATIBILITY.md: app routing, evidence and compatibility policy.
- CONTINUITY-FABRIC.md: typed handoff between native apps and CURIOID.
- BUILDING.md and Containerfile: experimental bootc image and native Qt Quick shell preview.
- schemas/: backend-neutral app registry and allowlisted bridge contracts.
- native-shell/app-resolver.*: deterministic runtime, architecture, RAM, virtualization and trust-aware route inspection.
- tests/: native contract checks.
- Website QOL/QA plan: ../../docs/WEBSITE-QOL-AND-QA.md.

## Implemented foundation

- Fedora bootc image recipe builds in CI and executes the native C++ resolver tests through CTest.
- The Qt Quick shell launcher exposes only four fixed application IDs: Files, Terminal, Settings and App Centre. No arbitrary executable path, shell command or argument list is accepted from QML.
- The manifest inspector is analysis-only. It does not download, install, modify or execute applications.
- Native parsing independently validates JSON types, bounds, nested fields, source URIs, compatibility evidence and policy arrays.
- A manifest cannot grant its own source or evidence trust. The trusted-source and trusted-evidence registries remain empty until independent verifiers are implemented.
- Unknown RAM, install-target storage and GPU requirements do not silently pass preflight checks.

## Product rule

One desktop, one application catalogue, one file manager, one permission model, one update/recovery path. Compatibility backends are selected automatically where possible and shown honestly to the user. No universal compatibility claims; no arbitrary shell-execution endpoint exposed to browser content.

App compatibility inspection is analysis-only. It does not install, download, execute or modify applications. Trusted source and compatibility registries are never populated from imported manifest claims.

This source tree is a native engineering foundation, not a finished OS image. The first release gate is a reproducible bootable VM/USB image with install, native Linux app install, file management, terminal, update and rollback working end-to-end.
