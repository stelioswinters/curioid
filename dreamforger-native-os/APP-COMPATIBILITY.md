# Application compatibility and routing

## Backends and policy

| Target | Preferred backend | Fallback | Product label |
|---|---|---|---|
| Linux GUI | Flatpak | Native RPM / AppImage when justified | Native |
| Linux developer tools | Toolbx / Distrobox | Host package only when necessary | Native |
| Windows desktop | Bottles-managed Wine | Windows VM via QEMU/KVM | Verified only after app-specific testing |
| Windows games | Steam Proton / UMU | Bottles or Windows VM | Per-game evidence |
| macOS userspace | Darling | Paired Mac companion | Experimental unless proven |
| macOS requiring full OS | Supported Apple Mac companion | None on generic PC | Requires Mac |
| Web app | Installed web app/PWA | Browser tab | Web |

## Resolver algorithm

1. Read a signed/verified app manifest and detect architecture, OS version, GPU/API requirements, file associations and publisher.
2. Query the local compatibility database for an exact or safely applicable test record.
3. Filter backends by actual host capabilities: CPU virtualization, GPU, RAM, disk, kernel modules and available runtimes.
4. Rank by app-specific verification, native integration, security isolation, performance and resource cost.
5. Present one recommended route plus alternatives when meaningful.
6. Explain additional runtime/VM downloads, Windows/macOS licences, disk use and limitations before installation.
7. Create isolated runtime state, install, run health checks and register a stable app ID.
8. Provide repair, change backend, export logs, preserve/remove user data and uninstall.

## Compatibility record

A test result must include:
- App ID, publisher, source URL and package hash/signature state.
- Exact app version and architecture.
- Backend and backend version.
- DREAMFORGER image digest and kernel version.
- CPU/GPU model and driver version.
- Test date, test suite version and result.
- Feature checks: launch, render, input, audio, files, networking, suspend/resume, update and uninstall.
- Known failures and severity.

Do not infer compatibility from an installer successfully launching. A real app workflow must be tested.

## Security boundary

- Flatpak portals for file, device, notification and URI access.
- Wine prefixes are per-app and have no broad home access by default.
- VM shared folders are opt-in and scoped to a user-selected folder.
- Never mount the host root filesystem into a guest.
- No auto-run of downloaded installers; verify source/hash and ask before execution.
- Windows/macOS media and licences are user supplied.
- Kernel drivers, anti-cheat and DRM are separately documented; no bypass claims.
