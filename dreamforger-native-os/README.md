# DREAMFORGER Native OS — engineering alpha

DREAMFORGER is being developed as a native, installable creative operating system with CURIOID as its companion creative hub. This folder contains the native OS source and build recipe; it is not a second website and has no independent public release number.

## Current implementation

- Fedora bootc 44 image recipe with KDE Plasma/KWin, SDDM, Dolphin, Konsole, System Settings, KDE Discover plus its Flatpak backend, Flatpak and desktop portals. A signed Flathub system-remote descriptor is included in the image and registered as a system remote during image assembly.
- Multi-stage image build: CMake/Qt compilers and development headers remain in the build stage and are not copied into the runtime image.
- Native Qt Quick shell preview with fixed, allowlisted launch IDs for Files, Terminal, Settings and App Centre. The UI cannot pass an arbitrary path, shell command, arguments, working directory or environment.
- App Centre opens KDE Discover. The image now includes Discover's Flatpak backend and a preconfigured, signature-verified Flathub remote. CI checks the package and remote configuration, but interactive browsing and an actual install/update/remove workflow remain unverified until the image is booted in a disposable VM. DREAMFORGER's own catalogue, transaction journal, permission review and rollback are not implemented.
- Native app-manifest inspector validates the schema and compatibility evidence, then reports a route. It is analysis-only and does not download, install, modify or execute applications.
- Native C++ contract tests run during the container build and in the conditional CI job. The same build also launches the compiled Qt Quick module offscreen through `dreamforger-shell-qml-smoke`, catching QML startup/import failures before the image is assembled.
- An optional manual QEMU evaluation-image path creates a QCOW2 disk with the current Image Builder tooling and an owner-supplied Ed25519 public key. The SSH/sudo configuration is isolated to a VM-only Containerfile target; the normal runtime target remains unchanged. The manual conversion and first VM boot still need to be run and verified.
- The first native app resolver supports Fedora/Flatpak, RPM, Toolbox/Distrobox, Wine/Proton and QEMU/KVM detection. Darling is listed only as experimental. No imported manifest can grant itself publisher or evidence trust.

## Architecture direction

- Fedora bootc and an immutable/transactional system image for atomic updates and rollback.
- KDE Plasma/Wayland and KWin as the tested compositor/window manager base; DREAMFORGER owns a cohesive shell and creative workflows without forking core desktop infrastructure prematurely.
- Flatpak for user applications, portals/KIO for user-mediated file access, and separate privileged policy for system RPM changes.
- Bottles/Wine and Proton/UMU as per-app Windows compatibility paths, with QEMU/KVM as an isolated Windows guest fallback.
- Darling as an experimental macOS compatibility route only. Software requiring actual macOS uses a paired supported Mac; macOS virtualisation is not offered on generic PC hardware.
- One local-first CURIOID/DREAMFORGER data and handoff model through versioned, allowlisted contracts. Browser code never gets arbitrary host shell access.

## What is not production-ready yet

There is no installer ISO, signed update channel, Secure Boot qualification, disk-encryption flow, recovery environment, transactional App Centre, production native bridge, Windows app compatibility matrix, macOS compatibility claim or physical-hardware qualification. The current native build is an engineering alpha foundation. The website CI image-build success proves that the container recipe builds and its tests pass; it does not prove that the image installs or operates reliably on a real PC.

## Project map

- `ARCHITECTURE.md`: system boundaries and security model.
- `PRODUCT-EXPERIENCE.md`: native UX direction and workflows.
- `ROADMAP.md`: milestones, acceptance gates and dependencies.
- `APP-COMPATIBILITY.md`: evidence-driven runtime selection policy.
- `CONTINUITY-FABRIC.md`: safe data handoff between native apps and CURIOID.
- `BUILDING.md` and `Containerfile`: reproducible development/CI image build.
- `schemas/`: native app and bridge contracts.
- `native-shell/`: Qt Quick shell and C++ compatibility resolver.
- `tests/`: schema and native contract tests.

The single user-facing release authority remains the CURIOID homepage footer. DREAMFORGER follows that release and does not publish a separate version number.
