# DREAMFORGER OS — Architecture

**Status:** engineering baseline proposal. **Target:** a real bootable Linux desktop distribution, initially x86_64 UEFI.

## Product shape

DREAMFORGER OS is not a custom Linux kernel project. It is a complete OS distribution built on the Linux kernel with its own desktop experience, system services, app catalogue, installer, updates, recovery and compatibility runtimes.

The desktop combines a macOS-inspired global menu, polished window controls, workspaces and drag/drop; a Windows-inspired launcher, taskbar/dock, system tray, notifications and familiar app installation; and a Linux-inspired open package ecosystem, powerful terminal, tiling, containers and advanced controls. These are one coherent design language, not separate skins. KWin remains the only window manager/compositor.

## Foundation decision

Use Fedora Kinoite as the reference desktop and compatibility test bed, but build the product image as a Fedora bootc-derived image with a KDE Plasma/Wayland session. This avoids treating Kinoite itself as a custom-image authoring platform while using the same Fedora ecosystem. bootc makes the OS image reproducible and deployable; image-builder can turn it into qcow2/ISO artifacts. The initial prototype keeps Plasma as the recoverable session and launches DREAMFORGER as a native Qt Quick shell application. Only promote it to the primary shell after session recovery, accessibility, multi-monitor and crash-restart gates pass. Validate hardware, GPU, Wi-Fi, suspend/resume and VM support before freezing the base.

## Layer map

1. **Base OS:** Linux kernel, systemd, bootloader, firmware, Mesa/vendor drivers, filesystem, encryption and recovery.
2. **Desktop session:** Plasma/Wayland, KWin, native Qt/QML shell, app launcher, global menu, taskbar, workspaces, notification centre, quick settings and accessibility.
3. **Application platform:** one app registry and app centre; install/update/repair/remove; file associations; permissions; compatibility metadata.
4. **Runtimes:** Linux native/Flatpak; Windows Wine/Bottles/Proton and Windows VM fallback; macOS Darling experimental; full alternate OS via QEMU/KVM.
5. **Integration:** D-Bus, XDG Desktop Portals, KIO, MIME/desktop files, clipboard, audio, printing, notifications, input and window activation.
6. **CURIOID:** native companion adapter that preserves current project IDs, data schemas, artifacts and Exchange semantics.

## App installation

One catalogue routes apps to the correct backend:
- Linux desktop apps: Flatpak/Flathub first; native RPM for OS components; AppImage where justified.
- Linux CLI/dev tools: Toolbx/Distrobox or native packages.
- Windows desktop software: Wine with isolated Bottles-managed prefixes first. Use Proton/UMU for suitable games. Use a user-provided, licensed Windows VM when the app needs Windows itself.
- macOS software: Darling only for app/version/architecture combinations proven in the compatibility database. Otherwise offer a user's own supported Mac as a companion endpoint.
- Other OS images: QEMU/KVM managed by libvirt.

Installation detects actual binary architecture, verifies source/signature where possible, checks compatibility, shows disk/RAM needs, creates an isolated prefix/VM, requests permissions and registers launch/file associations. Support repair, runtime switching, per-app settings, logs, rollback, uninstall and optional data retention. No package can inject an arbitrary host command into the launcher. Privileged system changes go through PolicyKit. Advanced mode exposes the real power of the system, with clear source and privilege information rather than arbitrary hidden restrictions.

## Windows support

Wine translates Windows APIs without running a full Windows guest. Bottles provides isolated app environments and runner selection. Proton/UMU is appropriate for games. QEMU/KVM + libvirt is the fallback where a genuine Windows kernel is required; RemoteApp-style integration can present guest windows inside the DREAMFORGER desktop. Windows media/licences are user-provided. Kernel anti-cheat, low-level drivers, DRM and device-specific applications may still fail.

WinBoat is a useful implementation reference for seamless Windows VM apps, shared folders and RemoteApp, but its own site labels the current product beta. Do not make a beta project a core dependency before independent stress tests.

## macOS support

Darling runs Darwin/macOS userspace on Linux without booting a full macOS VM. Treat it as experimental and gate every app by tested version, architecture and framework support. Its November 16, 2026 developer update describes a newly launched AppDB that is mostly empty, early GUI work and initial bundled GUI apps. This is progress, not universal Mac GUI compatibility.

A full macOS guest is not a general fallback on generic PC hardware. Apple's published macOS terms restrict running Apple software on non-Apple-branded computers. Do not bundle macOS images, bypass restrictions or advertise Hackintosh as supported. For professional software requiring actual macOS, connect to a user's supported Mac under the applicable licence.

## Native bridge to CURIOID

Use a versioned native bridge, backed by D-Bus on the Linux host and an authenticated helper where needed. Its only methods should be named capabilities: system.getCapabilities, system.getHealth, apps.list, apps.open (stable app ID only), files.open, files.save (opaque, expiring handles), projects.import, projects.export and notifications.create.

Security:
- Explicit pairing and revocation; allowlist CURIOID origins.
- Short-lived session token and nonce; validate Origin/Host and CSRF.
- Loopback-only service binding; never expose D-Bus directly to a webpage.
- PolicyKit for privileged operations; audit every privileged call.
- No generic exec(command) method.
- No unrestricted home-directory scanning; file capabilities expire and remain scoped.

CURIOID Kernel/Connect/Exchange remains authoritative for creative project communication. The bridge is an adapter, not a second bus.

## Update and recovery

Separate OS image, application/runtime and user-data update channels. Sign release manifests, support stable/preview/experimental, run health probes after updates and roll back automatically when boot/desktop/network/storage/GPU/audio checks fail. Provide safe graphics, recovery, backup restore and diagnostic export. Snapshots complement, but do not replace, off-device backups.

## First supported hardware

x86_64 UEFI PCs, Intel and AMD CPUs, Intel/AMD graphics first-class, NVIDIA tested separately, common Wi-Fi/Bluetooth/audio/USB/display, Secure Boot and encryption. Hardware virtualization (VT-x/AMD-V) for VMs. Hybrid target: 16 GB RAM minimum, 32 GB strongly preferred for large creative apps and a Windows VM concurrently. Treat ARM64 as a later validated target.

## Native alpha definition of done

Install to a spare PC or VM, boot directly to DREAMFORGER without opening a browser, work without a mandatory cloud account, connect network, mount storage, install/remove a Flatpak, launch a native Linux app, use a real terminal, roll back a system update, open CURIOID projects, create a Wine prefix and run one curated known-good Windows app, and install a user-provided Windows image in a VM. All critical actions need repeatable tests and a recovery path. Do not claim universal macOS GUI support.

## References

- Fedora Kinoite: https://fedoraproject.org/atomic-desktops/kinoite/
- KWin scripting: https://develop.kde.org/docs/plasma/kwin/
- Flatpak permissions/portals: https://docs.flatpak.org/en/latest/sandbox-permissions.html
- Wine: https://www.winehq.org/
- Bottles runners: https://usebottles.com/runners
- Valve Proton: https://github.com/ValveSoftware/Proton
- QEMU/KVM: https://ubuntu.com/server/docs/virtualization-qemu/
- WinBoat: https://www.winboat.app/
- Darling: https://darlinghq.org/
- Darling AppDB/GUI update (2026-11-16): https://blog.darlinghq.org/2026/11/16/appdb-and-old-games/
- Apple software agreements: https://www.apple.com/legal/sla/
