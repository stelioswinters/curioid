# Building the native prototype

## Build the image container

On a Fedora or other Podman-capable Linux host:

```bash
podman build -f Containerfile -t localhost/dreamforger-os:dev .
```

This builds the bootc container image. It does **not** create an installer ISO or prove that it boots on physical hardware.

## Run the native shell in a desktop session

The Containerfile installs the shell binary and a desktop entry. On a booted test image, launch **DREAMFORGER Shell Preview** from the app launcher. It opens as a normal native Qt Quick application inside Plasma. This is deliberate: do not replace the default desktop shell until the native app launcher, session recovery, accessibility, multi-monitor behavior and crash recovery have passed testing.

## Build an installer image

Use the upstream bootc image-builder workflow after the container build succeeds. Start with a disposable QEMU/KVM VM and qcow2 disk. Only create a USB installer after the VM has passed install, boot, update, rollback and recovery tests.

## First boot test gate

- UEFI boot and installer complete.
- SDDM login works and recovery console is available.
- Plasma desktop remains usable if DREAMFORGER shell crashes.
- Files, Terminal, Settings and Discover launch from the shell.
- Reboot, suspend/resume and display resize work.
- OS update and rollback return to a working desktop.
- No user files are lost during failed update or rollback.

Do not install this experimental image over a user's only computer.
