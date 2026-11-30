import base64
import configparser
import json
import pathlib
import unittest

from jsonschema import Draft202012Validator, FormatChecker

ROOT = pathlib.Path(__file__).resolve().parents[1]


class NativeContracts(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app_schema = json.loads(
            (ROOT / "schemas/application.schema.json").read_text(encoding="utf-8")
        )
        cls.bridge_schema = json.loads(
            (ROOT / "schemas/native-bridge-request.schema.json").read_text(
                encoding="utf-8"
            )
        )
        Draft202012Validator.check_schema(cls.app_schema)
        Draft202012Validator.check_schema(cls.bridge_schema)
        cls.app_validator = Draft202012Validator(
            cls.app_schema, format_checker=FormatChecker()
        )
        cls.bridge_validator = Draft202012Validator(
            cls.bridge_schema, format_checker=FormatChecker()
        )

    def valid_application(self):
        return {
            "schemaVersion": 1,
            "id": "org.dreamforger.files",
            "name": "DREAMFORGER Files",
            "platform": "linux",
            "backend": "flatpak",
            "state": "available",
            "permissions": ["files-selected"],
        }

    def valid_bridge_request(self):
        return {
            "protocolVersion": 1,
            "requestId": "f2f03e5a-8e5c-4e31-b1d4-0b7f91e5e9d8",
            "sessionNonce": "0123456789abcdef0123456789abcdef",
            "method": "apps.open",
            "params": {"appId": "org.dreamforger.files", "arguments": ["--new-window"]},
        }


    def test_discover_flatpak_backend_and_signed_flathub_remote_are_in_image(self):
        containerfile = (ROOT / "Containerfile").read_text(encoding="utf-8")
        remote_path = ROOT / "config/flathub.flatpakrepo"
        self.assertTrue(remote_path.is_file(), "The image must ship a static Flathub remote descriptor.")
        self.assertIn("plasma-discover-flatpak", containerfile)
        self.assertIn("systemctl set-default graphical.target", containerfile)
        self.assertIn(
            "COPY config/flathub.flatpakrepo /usr/share/flatpak/remotes.d/flathub.flatpakrepo",
            containerfile,
        )
        self.assertIn("flatpak remote-add --system --if-not-exists flathub", containerfile)
        self.assertIn("flatpak remotes --system --columns=name", containerfile)
        self.assertNotIn("--no-gpg-verify", containerfile.lower())

        remote = configparser.ConfigParser(interpolation=None)
        remote.read_string(remote_path.read_text(encoding="utf-8"))
        self.assertIn("Flatpak Repo", remote)
        self.assertEqual(remote["Flatpak Repo"]["title"], "Flathub")
        self.assertEqual(remote["Flatpak Repo"]["url"], "https://dl.flathub.org/repo/")
        self.assertEqual(remote["Flatpak Repo"]["homepage"], "https://flathub.org/")
        decoded_key = base64.b64decode(remote["Flatpak Repo"]["gpgkey"], validate=True)
        self.assertGreater(len(decoded_key), 1024, "The Flathub signing key must not be truncated.")
        self.assertEqual(decoded_key[0], 0x99, "The key must begin with an OpenPGP public-key packet.")
        self.assertEqual(decoded_key[3], 0x04, "The Flathub signing key must be an OpenPGP v4 public key.")

    def test_native_shell_qml_startup_has_offscreen_ctest_smoke(self):
        main_source = (ROOT / "native-shell/main.cpp").read_text(encoding="utf-8")
        cmake = (ROOT / "native-shell/CMakeLists.txt").read_text(encoding="utf-8")
        self.assertIn('app.arguments().contains(QStringLiteral("--smoke-test"))', main_source)
        self.assertIn(
            "add_test(NAME dreamforger-shell-qml-smoke COMMAND dreamforger-shell --smoke-test)",
            cmake,
        )
        self.assertIn('ENVIRONMENT "QT_QPA_PLATFORM=offscreen"', cmake)
        self.assertIn("TIMEOUT 20", cmake)

    def test_vm_evaluation_target_and_manual_qcow2_workflow_are_key_only(self):
        containerfile = (ROOT / "Containerfile").read_text(encoding="utf-8")
        workflow = (ROOT.parent / ".github/workflows/browser-quality.yml").read_text(encoding="utf-8")
        vm_start = containerfile.index("FROM runtime AS vm")
        final_start = containerfile.index("FROM runtime AS final")
        self.assertLess(vm_start, final_start, "The default final target must remain the ordinary runtime image.")
        self.assertNotIn("NOPASSWD", containerfile[:vm_start], "VM-only sudo policy must not leak into the normal image.")
        self.assertNotIn("openssh-server sudo firewalld", containerfile[:vm_start])
        vm_stage = containerfile[vm_start:final_start]
        self.assertIn("DREAMFORGER_VM_SSH_PUBLIC_KEY", vm_stage)
        self.assertIn("openssh-server sudo firewalld", vm_stage)
        self.assertIn("firewall-offline-cmd --zone=public --add-service=ssh", vm_stage)
        self.assertIn("dreamforger ALL=(root) NOPASSWD: /usr/bin/passwd dreamforger", vm_stage)
        self.assertIn("password_authentication = false", vm_stage)
        self.assertIn('permit_root_login = "no"', vm_stage)
        self.assertIn("/usr/lib/image-builder/bootc/blueprint.toml", vm_stage)

        self.assertIn("build_vm_image:", workflow)
        self.assertIn("vm_ssh_public_key:", workflow)
        self.assertIn("MANUAL_VM_IMAGE", workflow)
        self.assertIn("boot_vm_image:", workflow)
        self.assertIn("MANUAL_VM_BOOT", workflow)
        self.assertIn("qemu-system-x86_64", workflow)
        self.assertIn("guest-ping", workflow)
        self.assertIn("guest-exec-status", workflow)
        self.assertIn("systemctl is-active sddm.service", workflow)
        self.assertIn("qemu-guest-agent", vm_stage)
        self.assertIn("ghcr.io/osbuild/image-builder-cli:latest", workflow)
        self.assertIn("--bootc-default-fs ext4", workflow)
        self.assertIn("ssh-keygen -q -t ed25519", workflow)
        self.assertIn("qemu-img check", workflow)
        self.assertIn("DREAMFORGER-UEFI-TEST.qcow2", workflow)
        self.assertIn("retention-days: 7", workflow)
        self.assertNotIn("VM_SSH_PRIVATE_KEY", workflow, "The workflow must never request or persist a private key.")

    def test_application_manifest_accepts_native_linux_app(self):
        self.assertEqual(list(self.app_validator.iter_errors(self.valid_application())), [])

    def test_bridge_accepts_scoped_app_launch(self):
        self.assertEqual(
            list(self.bridge_validator.iter_errors(self.valid_bridge_request())), []
        )

    def test_bridge_rejects_arbitrary_execution_and_unknown_fields(self):
        request = self.valid_bridge_request()
        request["method"] = "system.exec"
        request["params"] = {"command": "rm -rf /"}
        self.assertTrue(list(self.bridge_validator.iter_errors(request)))

        request = self.valid_bridge_request()
        request["unreviewed"] = True
        self.assertTrue(list(self.bridge_validator.iter_errors(request)))

    def test_bridge_requires_app_id_for_launch(self):
        request = self.valid_bridge_request()
        request["params"] = {"arguments": ["--new-window"]}
        self.assertTrue(list(self.bridge_validator.iter_errors(request)))

    def test_launcher_has_only_known_app_ids(self):
        source = (ROOT / "native-shell/main.cpp").read_text(encoding="utf-8")
        for app_id in ["files", "terminal", "settings", "software"]:
            self.assertIn('{"' + app_id + '"', source)
        self.assertIn("QProcess::startDetached", source)
        for app_id, executable in [
            ("files", "/usr/bin/dolphin"),
            ("terminal", "/usr/bin/konsole"),
            ("settings", "/usr/bin/systemsettings"),
            ("software", "/usr/bin/plasma-discover"),
        ]:
            self.assertIn('{"' + app_id + '", "' + executable + '"}', source)
        for forbidden in ["system(", "startCommand(", "QProcess::execute(", "popen(", "execvp("]:
            self.assertNotIn(forbidden, source)
        self.assertIn("kMaximumManifestBytes", source)

    def test_application_schema_requires_evidence_for_verified_claims(self):
        manifest = self.valid_application()
        manifest.update({"platform": "windows", "backend": "wine"})
        manifest["compatibility"] = {"status": "verified"}
        self.assertTrue(list(self.app_validator.iter_errors(manifest)))

        manifest["compatibility"]["evidence"] = {
            "id": "evidence-2026-01",
            "testedAt": "2026-11-20T12:00:00Z",
            "appVersion": "1.2.3",
            "backendVersion": "10.0",
            "hostProfile": "x86_64",
            "testSuiteVersion": "1",
            "result": "pass",
        }
        self.assertEqual(list(self.app_validator.iter_errors(manifest)), [])

    def test_application_schema_enforces_platform_backend_pair(self):
        manifest = self.valid_application()
        manifest.update({"platform": "linux", "backend": "wine"})
        self.assertTrue(list(self.app_validator.iter_errors(manifest)))

    def test_application_schema_bounds_resource_requirements(self):
        manifest = self.valid_application()
        manifest["resources"] = {"minimumRamMiB": 2_000_000}
        self.assertTrue(list(self.app_validator.iter_errors(manifest)))

        manifest["resources"] = {"minimumDiskMiB": 104_857_601}
        self.assertTrue(list(self.app_validator.iter_errors(manifest)))

    def test_application_schema_rejects_mistyped_resource_requirements(self):
        invalid_values = ["1024", 1024.5, True, None]
        for value in invalid_values:
            with self.subTest(value=value):
                manifest = self.valid_application()
                manifest["resources"] = {"minimumRamMiB": value}
                self.assertTrue(list(self.app_validator.iter_errors(manifest)))

        manifest = self.valid_application()
        manifest["resources"] = {"requiresVirtualization": "false"}
        self.assertTrue(list(self.app_validator.iter_errors(manifest)))

    def test_application_schema_rejects_unknown_nested_properties(self):
        manifest = self.valid_application()
        manifest["resources"] = {"unreviewedRequirement": True}
        self.assertTrue(list(self.app_validator.iter_errors(manifest)))

        manifest = self.valid_application()
        manifest["source"] = {"uri": "https://packages.example.invalid/app",
                              "unreviewedTrustFlag": True}
        self.assertTrue(list(self.app_validator.iter_errors(manifest)))

    def test_application_schema_rejects_duplicate_architecture_entries(self):
        manifest = self.valid_application()
        manifest["architecture"] = ["x86_64", "x86_64"]
        self.assertTrue(list(self.app_validator.iter_errors(manifest)))

    def test_application_schema_rejects_unknown_top_level_fields(self):
        manifest = self.valid_application()
        manifest["installCommand"] = "arbitrary host command"
        self.assertTrue(list(self.app_validator.iter_errors(manifest)))

    def test_application_schema_requires_absolute_secure_source_uri(self):
        invalid_uris = ["/etc/passwd", "http://packages.example.invalid/app", ""]
        for uri in invalid_uris:
            with self.subTest(uri=uri):
                manifest = self.valid_application()
                manifest["source"] = {"id": "trusted-fedora", "uri": uri}
                self.assertTrue(list(self.app_validator.iter_errors(manifest)))

        manifest = self.valid_application()
        manifest["source"] = {
            "id": "trusted-fedora",
            "uri": "https://packages.example.invalid/app",
        }
        self.assertEqual(list(self.app_validator.iter_errors(manifest)), [])


if __name__ == "__main__":
    unittest.main()
