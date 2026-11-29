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
