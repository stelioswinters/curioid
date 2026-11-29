import json
import pathlib
import unittest
from jsonschema import Draft202012Validator, FormatChecker

ROOT = pathlib.Path(__file__).resolve().parents[1]

class NativeContracts(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app_schema = json.loads((ROOT / "schemas/application.schema.json").read_text())
        cls.bridge_schema = json.loads((ROOT / "schemas/native-bridge-request.schema.json").read_text())
        Draft202012Validator.check_schema(cls.app_schema)
        Draft202012Validator.check_schema(cls.bridge_schema)
        cls.app_validator = Draft202012Validator(cls.app_schema, format_checker=FormatChecker())
        cls.bridge_validator = Draft202012Validator(cls.bridge_schema, format_checker=FormatChecker())

    def test_application_manifest_accepts_native_linux_app(self):
        manifest = {
            "schemaVersion": 1,
            "id": "org.dreamforger.files",
            "name": "DREAMFORGER Files",
            "platform": "linux",
            "backend": "flatpak",
            "state": "available",
            "permissions": ["files-selected"]
        }
        self.assertEqual(list(self.app_validator.iter_errors(manifest)), [])

    def test_bridge_accepts_scoped_app_launch(self):
        request = {
            "protocolVersion": 1,
            "requestId": "f2f03e5a-8e5c-4e31-b1d4-0b7f91e5e9d8",
            "sessionNonce": "0123456789abcdef0123456789abcdef",
            "method": "apps.open",
            "params": {"appId": "org.dreamforger.files", "arguments": ["--new-window"]}
        }
        self.assertEqual(list(self.bridge_validator.iter_errors(request)), [])

    def test_bridge_rejects_arbitrary_execution_and_unknown_fields(self):
        request = {
            "protocolVersion": 1,
            "requestId": "f2f03e5a-8e5c-4e31-b1d4-0b7f91e5e9d8",
            "sessionNonce": "0123456789abcdef0123456789abcdef",
            "method": "system.exec",
            "params": {"command": "rm -rf /"}
        }
        self.assertTrue(list(self.bridge_validator.iter_errors(request)))

    def test_bridge_requires_app_id_for_launch(self):
        request = {
            "protocolVersion": 1,
            "requestId": "f2f03e5a-8e5c-4e31-b1d4-0b7f91e5e9d8",
            "sessionNonce": "0123456789abcdef0123456789abcdef",
            "method": "apps.open",
            "params": {"arguments": ["--new-window"]}
        }
        self.assertTrue(list(self.bridge_validator.iter_errors(request)))

    def test_launcher_has_only_known_app_ids(self):
        source = (ROOT / "native-shell/main.cpp").read_text()
        for app_id in ["files", "terminal", "settings", "software"]:
            self.assertIn('{"' + app_id + '"', source)
        self.assertIn("QProcess::startDetached", source)
        self.assertNotIn("system(", source)

if __name__ == "__main__":
    unittest.main()


    def test_application_schema_requires_evidence_for_verified_claims(self):
        manifest = {
            "schemaVersion": 1, "id": "org.example.app", "name": "Example",
            "platform": "windows", "backend": "wine", "state": "available",
            "compatibility": {"status": "verified"}
        }
        self.assertTrue(list(self.app_validator.iter_errors(manifest)))
        manifest["compatibility"]["evidence"] = {
            "id": "evidence-2026-01", "testedAt": "2026-11-20T12:00:00Z",
            "appVersion": "1.2.3", "backendVersion": "10.0",
            "hostProfile": "x86_64", "testSuiteVersion": "1", "result": "pass"
        }
        self.assertEqual(list(self.app_validator.iter_errors(manifest)), [])

    def test_application_schema_enforces_platform_backend_pair(self):
        manifest = {
            "schemaVersion": 1, "id": "org.example.app", "name": "Example",
            "platform": "linux", "backend": "wine", "state": "available"
        }
        self.assertTrue(list(self.app_validator.iter_errors(manifest)))

    def test_application_schema_bounds_resource_requirements(self):
        manifest = {
            "schemaVersion": 1, "id": "org.example.app", "name": "Example",
            "platform": "linux", "backend": "flatpak", "state": "available",
            "resources": {"minimumRamMiB": 2000000}
        }
        self.assertTrue(list(self.app_validator.iter_errors(manifest)))
