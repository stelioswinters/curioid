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

## Resolver trust contract

Imported manifest fields are untrusted claims. source.signatureStatus is informational only and never grants trust. A source must be present in the host's independently maintained trusted-source registry. Verified/mostly-working/partial compatibility claims also need an evidence record whose ID is independently present in the host's trusted-evidence registry.

The current native shell deliberately starts with empty trust registries because the cryptographic repository/evidence verifier is not implemented yet. A manifest inspection can therefore report SOURCE NOT VERIFIED or EVIDENCE NOT VERIFIED; it will not recommend automatic installation. This is intentional fail-closed behavior, not a failed feature. The resolver is analysis-only and never downloads, installs, launches or executes a package.

## Native parser guarantees and unresolved probes

The C++ parser enforces its own input contract instead of relying exclusively on a separate schema-checking layer. It rejects unsupported root/nested fields, wrong JSON value types, fractional or out-of-range resource numbers, invalid source URI schemes, embedded HTTPS credentials, duplicate architecture declarations, incomplete evidence and evidence timestamps without an explicit timezone. It validates optional runtime, permissions, file associations, data-retention policy and compatibility arrays before returning a manifest.

The route resolver also fails closed when host capability information is incomplete:
- A declared RAM minimum with unknown host RAM returns RAM UNKNOWN and requires review.
- A declared free-disk minimum returns STORAGE NOT VERIFIED until the actual install destination is known and measured. Checking only the root filesystem would be misleading.
- A declared GPU API returns GPU REQUIREMENT NOT VERIFIED until the actual device and driver capability probe is implemented.
- An unknown host or manifest architecture requires review. A known mismatch is blocked.
- Experimental compatibility is always user-reviewed, even if an experimental opt-in flag is present.

These checks do not install or execute anything. They are preflight policy only. The next steps are a separately verified trust store, target-aware capability probes, a read-only catalogue and only then transactional Flatpak integration.

## Test expectations

Every resolver change must pass the native C++ CTest suite as part of the bootc image build, plus Python JSON Schema contract tests. Regression cases include forged source/evidence claims, exact-URI mismatches, stale/future evidence, malformed fields, unknown host RAM/architecture, and requirements that cannot yet be measured. Tests must run under CI discovery; test functions placed after an early unittest.main() block are not considered covered.
