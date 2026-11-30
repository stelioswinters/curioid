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

The repository workflow builds the normal runtime image and, in native-source validation, separately builds the VM-only stage using a temporary CI-generated SSH key. This checks package/configuration assembly; it does not upload that CI image. The normal runtime image remains free of the test SSH setup.

A separate, opt-in manual workflow can create a disposable UEFI/QEMU QCOW2 disk. It requires one Ed25519 **public** key, creates a VM-only account, disables SSH password authentication and root SSH login, adds a narrow one-command sudo rule for setting the graphical-login password, and uploads a checksum-protected artifact for seven days. An optional QEMU boot smoke starts that disk with UEFI firmware and uses a local-only virtio guest-agent channel to verify that the guest booted, the Discover Flatpak backend and Flathub remote are present, and SDDM is active. The guest agent and SSH access exist only in the VM evaluation target. This automated smoke still does not replace a graphical login or interactive app installation test.

## Build an opt-in QEMU evaluation disk

1. Create a dedicated Ed25519 key pair on the computer that will run the VM:
   ```bash
   ssh-keygen -t ed25519 -f ~/.ssh/dreamforger_vm
   ```
   Keep `dreamforger_vm` private. Only the contents of `dreamforger_vm.pub` are supplied to GitHub.
2. In GitHub, open **Actions → CURIOID platform quality → Run workflow** on `main`. Enable **Build a disposable UEFI/QEMU test disk** and paste the one-line contents of `dreamforger_vm.pub` into the public-key field. Optionally enable **Boot the disposable UEFI image in QEMU** to run the automated first-boot/service smoke before the artifact is uploaded. The boot option requires the build option. Never paste the private key.
3. Download the `dreamforger-uefi-qemu-evaluation-*` artifact within seven days. From the directory containing the files, run `sha256sum -c SHA256SUMS`.
4. Boot the QCOW2 in a disposable QEMU VM using UEFI firmware for your host:
   ```bash
   qemu-system-x86_64 \
     -machine q35 -m 8192 -smp 4 \
     -drive file=DREAMFORGER-UEFI-TEST.qcow2,if=virtio,format=qcow2 \
     -netdev user,id=net0,hostfwd=tcp:127.0.0.1:2222-:22 \
     -device virtio-net-pci,netdev=net0 \
     -bios /path/to/OVMF_CODE.fd
   ```
5. Connect from the host with the matching private key:
   ```bash
   ssh -i ~/.ssh/dreamforger_vm -p 2222 dreamforger@127.0.0.1
   sudo passwd dreamforger
   ```
   Then use the password you set at the SDDM graphical login.

The test-only sudo rule permits only `passwd dreamforger`. The VM SSH port should remain loopback-only; do not expose it to the public internet or install this evaluation image over a physical disk. The normal runtime target contains none of the VM-only SSH/sudo changes.

## VM-first validation

Use the opt-in QEMU QCOW2 artifact above, or build a disk locally with the current Image Builder tooling after the container build has passed. Keep the existing host OS and all personal disks disconnected from the test VM.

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
