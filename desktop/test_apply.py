"""Isolated tests: python -B -m unittest discover -s desktop -p 'test_*.py' -v."""

from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import apply


ORIGINAL = b"// synthetic unmodified desktop fixture\n"
PATCHED = b"// synthetic grouped client fixture\n"
DIRTY = b"// unrecognized client or backup\n"
ORIGINAL_HASH = apply.digest(ORIGINAL)
PATCHED_HASH = apply.digest(PATCHED)


class ReleasePinsTest(unittest.TestCase):
    def test_release_pins(self):
        self.assertEqual(apply.PACKAGE, "@deepseek-ai/dsh-client-ui-model-selection")
        self.assertEqual(apply.VERSION, "0.2.2-rc.5")
        self.assertEqual(apply.ORIGINAL_SHA256, "48ccaabb92a3b40ac88ad42b2e1695057381ee53047da7d7b9bd04045040a96e")
        self.assertEqual(apply.PATCHED_SHA256, "56d293fb7fd8e664e10cfdab912b3f3d0f9c70e3f834e20026ab151de02a1958")
        self.assertEqual(apply.DEFAULT_BUNDLE, Path(apply.__file__).resolve().with_name("client.js"))


class FixtureTest(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory(prefix="isolated-dsh-menu-")
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.pkg = self.root / "fixture app" / "model package"
        self.lib = self.pkg / "lib"
        self.lib.mkdir(parents=True)
        self.manifest_path = self.pkg / "package.json"
        self.manifest = {
            "name": apply.PACKAGE,
            "version": apply.VERSION,
            "exports": {"./client": {"default": "./lib/client.js"}},
        }
        self.write_manifest()
        self.target = self.lib / "client.js"
        self.target.write_bytes(ORIGINAL)
        self.bundle = self.root / "fixture bundle.js"
        self.bundle.write_bytes(PATCHED)
        self.backup = self.lib / apply.BACKUP_NAME
        self.other = self.lib / "index.js"
        self.other.write_bytes(b"// unmanaged\n")
        pins = patch.multiple(apply, ORIGINAL_SHA256=ORIGINAL_HASH, PATCHED_SHA256=PATCHED_HASH)
        pins.start()
        self.addCleanup(pins.stop)

    def write_manifest(self):
        self.manifest_path.write_bytes(json.dumps(self.manifest).encode("utf-8-sig"))

    def cli(self, *args, bundle=None):
        out, err = StringIO(), StringIO()
        full_args = [*args, "--package-dir", str(self.pkg)]
        if bundle is not None:
            full_args += ["--bundle", str(bundle)]
        with redirect_stdout(out), redirect_stderr(err):
            result = apply.main(full_args)
        return result, out.getvalue(), err.getvalue()

    def snapshot(self):
        return {p.relative_to(self.pkg): (p.read_bytes(), p.stat().st_mtime_ns)
                for p in self.pkg.rglob("*") if p.is_file()}

    def assert_rejected(self, *args, bundle=None, error):
        previous = self.snapshot()
        result, out, err = self.cli(*args, bundle=bundle)
        self.assertEqual(result, 1, (out, err))
        self.assertIn(error, err)
        self.assertEqual(self.snapshot(), previous)

    def test_default_status_is_read_only_and_ignores_bundle(self):
        before = self.snapshot()
        self.assertEqual(self.cli(bundle=self.root / "missing.js")[0], 0)
        self.assertEqual(self.cli("status")[0], 0)
        self.assertEqual(self.snapshot(), before)

    def test_default_windows_discovery_uses_only_local_app_data(self):
        with patch.dict(os.environ, {"LOCALAPPDATA": str(self.root)}, clear=True):
            expected = (self.root / "Programs" / "DeepSeek Harness" / "resources" / "app" / "dsh"
                        / "node_modules" / apply.PACKAGE)
            self.assertEqual(apply.default_package_dir(), expected)
        with patch.dict(os.environ, {}, clear=True):
            with self.assertRaises(apply.PatchError):
                apply.default_package_dir()

    def test_install_then_rollback_then_reinstall(self):
        before = self.snapshot()
        code, out, err = self.cli("install", bundle=self.bundle)
        self.assertEqual(code, 0, err)
        self.assertIn(PATCHED_HASH, out)
        self.assertIn(apply.WARNING, err)
        self.assertEqual(self.target.read_bytes(), PATCHED)
        self.assertEqual(self.backup.parent, self.target.parent)
        self.assertEqual(self.backup.read_bytes(), ORIGINAL)
        saved_backup = self.backup.stat().st_mtime_ns
        self.assertIn("已安装分组补丁", self.cli("status")[1])
        after = self.snapshot()
        self.assertEqual(self.cli("install", bundle=self.bundle)[0], 0)
        self.assertEqual(self.snapshot(), after)
        code, out, err = self.cli("rollback", bundle=self.root / "missing.js")
        self.assertEqual(code, 0, err)
        self.assertIn(ORIGINAL_HASH, out)
        self.assertEqual(self.target.read_bytes(), ORIGINAL)
        after = self.snapshot()
        self.assertEqual(self.cli("rollback")[0], 0)
        self.assertEqual(self.snapshot(), after)
        self.assertEqual(self.cli("install", bundle=self.bundle)[0], 0)
        self.assertEqual(self.target.read_bytes(), PATCHED)
        self.assertEqual(self.backup.read_bytes(), ORIGINAL)
        self.assertEqual(self.backup.stat().st_mtime_ns, saved_backup)
        for relative, record in before.items():
            if relative != self.target.relative_to(self.pkg):
                self.assertEqual(self.snapshot()[relative], record)
        self.assertFalse(list(self.lib.glob("*.pending")))

    def test_rejects_unknown_runtime_even_with_same_manifest(self):
        self.target.write_bytes(DIRTY)
        for action in ("status", "install", "rollback"):
            with self.subTest(action=action):
                self.assert_rejected(action, bundle=self.bundle, error="未知安装")

    def test_rejects_wrong_package_version_and_client_entry(self):
        for changes in ({"name": "foreign"}, {"version": "0.2.2-rc.6"}, {"exports": {}},
                        {"exports": {"./client": {"default": "./lib/other.js"}}}):
            with self.subTest(changes=changes):
                updated = dict(self.manifest, **changes)
                self.manifest_path.write_text(json.dumps(updated), encoding="utf-8")
                self.assert_rejected("install", bundle=self.bundle, error="客户端入口" if changes == {"exports": {}} else "仅支持")

    def test_rejects_missing_and_dirty_payload_before_backup(self):
        self.assert_rejected("install", bundle=self.root / "missing.js", error="找不到文件")
        self.bundle.write_bytes(DIRTY)
        self.assert_rejected("install", bundle=self.bundle, error="载荷 SHA-256 不匹配")
        self.assertFalse(self.backup.exists())

    def test_rejects_dirty_payload_even_when_installed(self):
        self.target.write_bytes(PATCHED)
        self.backup.write_bytes(ORIGINAL)
        self.bundle.write_bytes(DIRTY)
        self.assert_rejected("install", bundle=self.bundle, error="载荷 SHA-256 不匹配")

    def test_rejects_patched_client_without_backup(self):
        self.target.write_bytes(PATCHED)
        for action in ("status", "rollback", "install"):
            with self.subTest(action=action):
                self.assert_rejected(action, bundle=self.bundle, error="找不到可验证的原版备份")

    def test_rejects_unknown_backup_without_overwriting_it(self):
        self.backup.write_bytes(DIRTY)
        self.assert_rejected("install", bundle=self.bundle, error="未知备份")
        self.target.write_bytes(PATCHED)
        self.assert_rejected("status", error="未知备份")
        self.assert_rejected("rollback", error="未知备份")

    def test_rejects_non_regular_backup_path(self):
        self.backup.mkdir()
        self.assert_rejected("install", bundle=self.bundle, error="类型不符")
        self.assertTrue(self.backup.is_dir())

    def test_failed_atomic_replace_preserves_original_and_verified_backup(self):
        with patch.object(apply.os, "replace", side_effect=PermissionError("locked")):
            code, out, err = self.cli("install", bundle=self.bundle)
        self.assertEqual(code, 1, (out, err))
        self.assertIn("无法原子替换客户端", err)
        self.assertEqual(self.target.read_bytes(), ORIGINAL)
        self.assertEqual(self.backup.read_bytes(), ORIGINAL)
        self.assertFalse(list(self.lib.glob("*.pending")))
        self.assertEqual(self.cli("install", bundle=self.bundle)[0], 0)

    def test_backup_publication_does_not_overwrite_late_unknown_backup(self):
        operation = "rename" if os.name == "nt" else "link"
        publish = getattr(apply.os, operation)

        def create_competing_backup(source, destination):
            destination.write_bytes(DIRTY)
            return publish(source, destination)

        with patch.object(apply.os, operation, side_effect=create_competing_backup):
            code, out, err = self.cli("install", bundle=self.bundle)
        self.assertEqual(code, 1, (out, err))
        self.assertIn("备份 SHA-256 不匹配", err)
        self.assertEqual(self.target.read_bytes(), ORIGINAL)
        self.assertEqual(self.backup.read_bytes(), DIRTY)
        self.assertFalse(list(self.lib.glob("*.pending")))

    def test_final_verification_will_not_claim_success_or_overwrite_unknown_content(self):
        replace = apply.os.replace

        def simulate_update_after_replace(source, destination):
            replace(source, destination)
            destination.write_bytes(DIRTY)

        with patch.object(apply.os, "replace", side_effect=simulate_update_after_replace):
            code, out, err = self.cli("install", bundle=self.bundle)
        self.assertEqual(code, 1, (out, err))
        self.assertIn("替换后的校验失败", err)
        self.assertNotIn("安装成功", out)
        self.assertEqual(self.target.read_bytes(), DIRTY)
        self.assertEqual(self.backup.read_bytes(), ORIGINAL)
        self.assertFalse(list(self.lib.glob("*.pending")))

    def test_change_detected_again_immediately_before_replace(self):
        ensure = apply.ensure_backup

        def write_after_backup(backup, original):
            result = ensure(backup, original)
            self.target.write_bytes(DIRTY)
            return result

        with patch.object(apply, "ensure_backup", side_effect=write_after_backup):
            code, out, err = self.cli("install", bundle=self.bundle)
        self.assertEqual(code, 1, (out, err))
        self.assertIn("可能已被其他程序修改", err)
        self.assertEqual(self.target.read_bytes(), DIRTY)
        self.assertEqual(self.backup.read_bytes(), ORIGINAL)
        self.assertFalse(list(self.lib.glob("*.pending")))


if __name__ == "__main__":
    unittest.main()
