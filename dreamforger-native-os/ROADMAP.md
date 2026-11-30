# DREAMFORGER OS — Milestones

## 0. Foundation and ownership
Create a dedicated native OS source tree, pin a Fedora Kinoite reference image, record licences/upstream update policy, define x86_64 hardware test rig, preserve CURIOID project IDs and Exchange schemas. Exit: reproducible build recipe and clean boot/install/rollback on a VM.

## 1. Bootable native desktop
Bootloader, installer profile, Plasma/Wayland, KWin, DREAMFORGER Qt/QML shell, launcher, taskbar, global menu, window controls, quick settings, notifications, workspaces, keyboard navigation and accessibility. Exit: cold boot, reboot, suspend/resume, display hotplug and rollback on reference hardware.

## 2. Native app centre
Flatpak install/update/remove/permissions; RPM system components; AppImage handling where appropriate; unified app search, install progress, repair, logs, data retention and runtime management. Exit: curated package matrix and no orphan entries or hidden data deletion.

## 3. Native files and QOL
Real local/removable/network filesystems; tabs, split view, bookmarks, recents, search, preview, bulk rename, archives, trash, copy/move progress, conflict handling and file associations. Portal-based open/save dialogs. Exit: no data loss on interrupted transfer, permission failure or crash/restart.

## 4. Windows compatibility
Wine/Bottles isolated prefixes, Proton/UMU game path, per-app configuration and compatibility DB; QEMU/KVM + libvirt Windows VM fallback and RemoteApp integration. Exit: curated app matrix on AMD/Intel and selected NVIDIA hardware; clear anti-cheat/driver limitation reporting.

## 5. Linux and developer environments
Flatpak and native packages; Toolbx/Distrobox, SDKs, language runtimes, AppImage support, containers and VMs. Exit: development environments survive OS update/rollback and remain reproducible.

## 6. macOS compatibility
Darling as optional experimental runtime with disposable DPREFIX, versioned AppDB, positive-only support labels and a Mac companion path for apps requiring real macOS. Any macOS VM is only on supported Apple hardware and within licence terms. Exit: measured coverage, no universal claim.

## 7. Installer, security and recovery
Encryption, Secure Boot, firewall, permissions, signed updates, health-gated rollback, backup/restore, safe graphics, driver validation and recovery media. Exit: non-developer can install and recover the reference system.

## 8. Public native alpha
Downloadable image, checksums/signatures, reproducible metadata, stable/preview/experimental channels, compatibility database and release notes. Exit: no unresolved critical data-loss/security defects.

## Current implementation baseline — 2026-11-30

The experimental Fedora 44 bootc image builds in CI using separate build and runtime stages, so compilers and Qt development packages do not ship in the runtime image. The native Qt Quick shell has a fixed-ID launcher for Files, Terminal, Settings and App Centre. CI runs both the C++ app-resolver CTest and an offscreen `dreamforger-shell-qml-smoke` test that instantiates the compiled QML interface. The application manifest inspector remains analysis-only: no package downloads, installs, filesystem writes or application execution are exposed through it. The browser CURIOID experience remains separate and independently usable.

The resolver validates JSON types and bounds in native code instead of assuming that every imported manifest passed the Python/JSON Schema validator. It rejects unknown fields and malformed nested objects, requires timezone-bearing evidence timestamps, checks exact source ID/URI matches against a host registry, and requires a separately trusted evidence digest. A declared RAM requirement with unknown host RAM requires review. A declared storage or GPU API requirement also requires review until the actual target volume and graphics driver can be measured. These are explicit incomplete probes, not automatic passes.

Trust registries remain empty until their independent verification mechanisms are implemented. An empty registry intentionally means there is no verified installer recommendation. Do not populate trust by importing an app's own manifest or signatureStatus.

## Next implementation gates

1. **Independent trust service.** Define a versioned trust-store format, pinned key lifecycle, revocation and expiry, canonical evidence serialization, key rotation, audit records and recovery. Verify signed catalogues and evidence bundles in a dedicated library. Imported app records must never be able to add trusted keys or evidence digests.
2. **Target-aware capability probes.** Measure the actual destination filesystem, available bytes and mount flags; detect GPU vendor, device, driver and supported APIs; identify CPU features and kernel/runtime constraints. Probe results need timestamps and explicit unknown states. Until a probe can prove a requirement, route selection remains review-only.
3. **Native service boundary.** Implement a narrow D-Bus service with typed requests, session pairing, per-method capabilities, origin validation in the companion adapter, replay protection, rate limits and audit events. Use PolicyKit for privileged operations. No generic command, path, URL or process-execution method.
4. **Read-only App Centre catalogue.** Add catalogue browsing, search, source details, compatibility labels, permission summaries and backend availability before any install support. Use curated fixtures first; production records arrive only from the verified catalogue service.
5. **Transactional app management.** Add Flatpak as the first user-facing install backend. Model fetch, verification, permission review, install, health check, update, rollback and uninstall as cancellable states. Preserve user data by default; never delete app data silently. Keep system RPM changes behind a separate privileged policy.
6. **Native Files integration.** Use desktop portals/KIO for user-mediated open/save, not raw home-directory access. Add tabs, split view, recents, safe previews and transfer queues. Use disposable fixtures to test interruption, duplicate names, permission denial, removable media loss and crash recovery.
7. **Windows runtime integration.** Add Bottles-managed per-app Wine prefixes first, then Proton/UMU for suitable games. Keep prefixes isolated and permissions visible. Add a QEMU/KVM + libvirt fallback only after VM lifecycle, snapshots, licensing prompts, shared-folder scoping and recovery tests pass.
8. **macOS path.** Treat Darling as a separately versioned experimental runtime with app-specific test evidence. A paired supported Mac is the supported path for software requiring actual macOS. Do not advertise generic PC macOS virtualisation or bundle OS images.
9. **Boot, update and recovery.** Produce a signed bootable VM image first, then hardware installation media. Test Secure Boot, encryption, safe graphics, boot failures, update interruption, deployment rollback, recovery media and off-device backup restoration.
10. **Hardware and accessibility qualification.** Test Intel/AMD x86_64 first, integrated graphics first, NVIDIA separately, then suspend/resume, audio, Bluetooth, Wi-Fi, touch, multiple displays, high DPI, keyboard-only operation and screen readers. A successful container image build is not a hardware validation result.

## Disposable UEFI boot smoke — merged and CI-verified (2026-11-30)

PR #26 adds an opt-in QEMU/OVMF boot of the disposable QCOW2 image. The VM-only image gains `qemu-guest-agent`; the host connects over a private Unix socket and checks guest readiness, the Discover Flatpak backend, the registered Flathub system remote and SDDM service state. The guest agent is not added to the normal runtime image. The PR's standard quality workflow passed, including the native image build and website/browser checks. The optional QEMU boot itself has not yet been run with an owner-supplied public key. This is a stronger first-boot/service acceptance gate, but it does not verify a graphical login, Discover UI, actual app install/update/remove, hardware acceleration or rollback.

## Parallel CURIOID website work

1. Profile current release on desktop and low-memory/mobile; remeasure FCP/LCP/INP/CLS, long tasks, parse/eval, waterfalls and memory.
2. Split the large category bundles; keep catalogue metadata small and load project code only when opened.
3. Virtualise catalogue lists while preserving keyboard/anchor/accessibility behavior.
4. Defer inactive project CSS and remove duplicates only with visual regression proof.
5. Ensure mount/suspend/resume/dispose for all project timers, audio, workers, object URLs, observers and event listeners.
6. Global search, favourites, recents, command palette, consistent shortcuts, help, undo/redo, progress and recovery states.
7. Accessibility and responsive checks at 320/360/375/414/560/768/900/1024/desktop without removing content.
8. Keep one footer-owned release version, integrity metadata, offline shell, deploy and post-deploy smoke checks.

## Interaction test rule

Every action gets a stable action ID, owner, expected effect, safety class and fixture. Exercise every read-only and reversible action. Use disposable files/DBs for writes/deletes. Mock browser permissions, networking and devices first. Destructive reset/account/payment operations require disposable accounts or explicit manual sign-off. A button is covered only when its effect, error/cancel branches, keyboard path and cleanup are asserted.


## Native image optimisation and explicit release status — 2026-11-29

- The Containerfile now uses a build stage for Qt/CMake/GCC and a runtime stage for Plasma, Qt runtime libraries and the fixed-ID shell launcher. CI builds the same multi-stage image and runs CTest before copying the binary into the final image.
- The native App Centre still delegates to KDE Discover. A DREAMFORGER-owned Flatpak catalogue, source/publisher verification, permission summary, cancellable transaction journal, app data retention and rollback are not implemented yet.
- No custom native file manager, update daemon, installer ISO, Secure Boot chain, encryption wizard, recovery environment, hardware driver matrix or validated Windows/macOS compatibility environment is included yet.
- Keep KDE/Plasma as the mature desktop infrastructure instead of reimplementing window management. DREAMFORGER should concentrate on a polished shell, unified launch/search, creative workflows, permission-aware app centre and recovery. This reduces maintenance and runtime overhead.
- Production gate: the VM must install and boot from a signed image, retain user data across an interrupted update and rollback, recover from a failed shell session, run native Linux apps, and pass accessibility/hardware tests before a public installer is labelled production.


## Linux App Centre wiring — merged and image-build verified (2026-11-30)

The Fedora 44 runtime image now has a specific package gate for `plasma-discover-flatpak`, in addition to KDE Discover and Flatpak. It also installs a signed Flathub `.flatpakrepo` descriptor into Flatpak's system remote configuration directory. The image build verifies that the Flatpak backend RPM is installed and that the system Flathub remote is recognised by Flatpak.

This is the first concrete Linux app-centre foundation, not proof of interactive installs. PR #20 is merged as `70bc379f418d3484a4f5c8ce0de4963eaff69d7c`; its full browser suite, native schema/C++ contracts, source package and Fedora 44 bootc image build passed. PR #21 is merged as `8da7de0928eb812fbae697d3fad9040f3e8320e1`; its full workflow passed, including the native C++ resolver test and the new offscreen QML startup test. The Fedora build verifies the Discover Flatpak backend, signed Flathub descriptor and registered system remote. The next acceptance gate is still a graphical first boot in a disposable UEFI VM, opening Discover, searching a known test app, installing it from Flathub, launching it, updating it, removing it and confirming user-data behavior. Record the image digest, package versions, test app ID and VM profile before marking Linux app installation as working.


## Native Qt Quick startup smoke — merged and CI-verified (2026-11-30)

PR #21 adds an offscreen CTest which launches `dreamforger-shell --smoke-test`. The real Qt Quick module is loaded before the process exits. In the successful PR workflow, `dreamforger-app-resolver` passed and `dreamforger-shell-qml-smoke` passed; CTest reported 2/2 tests passed. The Fedora 44 image build then completed and recorded `linux/amd64` with an image size of 2,061,210,952 bytes. The image remained inside the CI runner; this workflow did not publish a bootable ISO or downloadable VM image.

The next evidence must come from a disposable UEFI VM: graphical login, shell recovery, real Discover operation, and one complete Flatpak install/launch/update/remove cycle. Keep that result separate from the successful QML startup and container-build checks.


## Optional QEMU evaluation-disk path — merged and VM-stage CI-verified; manual build pending (2026-11-30)

The Containerfile has a separate `vm` target for an owner-keyed disposable test image. It adds OpenSSH, a local firewall rule for SSH and a VM-only account configured from an Ed25519 public key. SSH password authentication and root SSH login are disabled. The only passwordless sudo permission is for `passwd dreamforger`, allowing the owner to set the account's SDDM password after connecting with the matching private key. The ordinary `final` target remains the unchanged runtime image.

The workflow builds the VM-only stage with a temporary CI-generated public key to check package, sudoers, firewall and blueprint assembly. PR #23 is merged; workflow run `46358665350` passed browser smoke, native contracts, source packaging, the standard Fedora 44 runtime image build and the separate VM-stage build. An opt-in manual run converts that image to a QCOW2 disk with the current Image Builder CLI, verifies it with `qemu-img`, computes SHA-256 and uploads a seven-day artifact. The ephemeral CI private key is not added to the image; the manual artifact uses only the owner-supplied public key.

The optional Image Builder conversion was skipped in PR CI because an owner public key is required. No disk artifact has yet been produced or booted. The next acceptance gate remains a real UEFI VM first boot followed by a Discover/Flatpak install, launch, update and remove cycle. Do not treat the workflow source or successful VM-stage container build as proof of that lifecycle.
