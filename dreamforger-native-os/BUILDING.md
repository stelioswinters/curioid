# Building the DREAMFORGER native engineering image

## Build with Podman

From the repository root:

```bash
podman build -f dreamforger-native-os/Containerfile \
  -t localhost/dreamforger-os:engineering dreamforger-native-os
```

The runtime image now includes KDE Discover's Flatpak backend and the signed Flathub remote descriptor at `/usr/share/flatpak/remotes.d/flathub.flatpakrepo`. The container build adds the signed local descriptor as a system remote using `flatpak remote-add --if-not-exists`, then checks that the backend package is installed and Flatpak recognises the system remote. This proves image configuration, not that Discover can successfully download and install an app; that still requires the disposable-VM test below.

The multi-stage recipe compiles the Qt Quick shell and runs CTest in a build stage. CTest runs `dreamforger-app-resolver` and `dreamforger-shell-qml-smoke`; the latter starts the compiled Qt Quick module with `QT_QPA_PLATFORM=offscreen` and exits before the GUI event loop. The final bootc image contains the desktop, runtime Qt libraries and the shell executable, not the CMake/GCC/Qt development toolchain. This validates QML startup in a headless process, not a graphical login or desktop session.

## CI artifact and limits

The repository workflow builds this image only when native OS source files change (or when explicitly requested). It records the image architecture and byte size, but does not upload the runner-local container image as a downloadable artifact. A successful image build does not create an installer ISO or VM disk, prove first boot, validate hardware drivers, or qualify rollback.

## VM-first validation

Use a disposable QEMU/KVM virtual machine with a separate qcow2 disk. Build a bootc installer with the upstream bootc image-builder tooling only after the container build has passed. Keep the existing host OS and all personal disks disconnected from the test VM.

Test, in order:

1. UEFI boot, installation to the disposable disk and first SDDM login.
2. Plasma remains usable if the DREAMFORGER shell fails or is terminated.
3. Files, Terminal, Settings and Discover launch from fixed IDs.
4. Keyboard-only operation, screen-reader labels, scaling, resize and multiple displays.
5. Network loss, package source failures, application install cancellation and reboot.
6. Suspend/resume, audio, graphics acceleration and virtual device handling.
7. Signed update, interrupted update, rollback and recovery media.
8. Export user data, restore into a fresh VM and compare file hashes.

Do not install the engineering image over a user's only computer. Do not publish it as a production OS until every critical install, boot, data-retention, security, update and recovery gate has reproducible evidence.
