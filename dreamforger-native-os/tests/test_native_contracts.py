import json
import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]

class NativeContracts(unittest.TestCase):
    def test_application_manifest_schema_is_valid_json(self):
        schema = json.loads((ROOT / "schemas/application.schema.json").read_text())
        self.assertEqual(schema["title"], "DREAMFORGER Application Manifest")
        self.assertIn("backend", schema["properties"])

    def test_native_bridge_is_allowlisted_and_has_no_exec(self):
        schema = json.loads((ROOT / "schemas/native-bridge-request.schema.json").read_text())
        methods = schema["properties"]["method"]["enum"]
        self.assertIn("apps.open", methods)
        self.assertNotIn("exec", methods)
        self.assertNotIn("system.exec", methods)

    def test_launcher_has_only_known_app_ids(self):
        source = (ROOT / "native-shell/main.cpp").read_text()
        for app_id in ["files", "terminal", "settings", "software"]:
            self.assertIn('{"' + app_id + '"', source)
        self.assertIn("QProcess::startDetached", source)
        self.assertNotIn("system(", source)

if __name__ == "__main__":
    unittest.main()
