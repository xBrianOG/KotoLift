import hashlib
from pathlib import Path
import tempfile
import time
import unittest
from unittest.mock import patch
import io
from generator import assets


class Response(io.BytesIO):
    def __init__(self, data, size=None):
        super().__init__(data)
        self.headers = {"Content-Length": str(len(data) if size is None else size)}


class AssetTests(unittest.TestCase):
    def test_download_length_hash_and_atomicity(self):
        content = b"public-model-fixture"
        spec = ("https://github.com/x", len(content), hashlib.sha256(content).hexdigest())
        with tempfile.TemporaryDirectory() as td:
            out = Path(td) / "model.bin"
            with patch.object(assets.urllib.request, "build_opener") as factory:
                factory.return_value.open.return_value = Response(content)
                assets.download(spec, out, time.monotonic() + 10)
            self.assertEqual(out.read_bytes(), content)
            self.assertTrue(assets.verified_file(out, spec))
            out.unlink()
            with patch.object(assets.urllib.request, "build_opener") as factory:
                factory.return_value.open.return_value = Response(b"bad")
                with self.assertRaises(assets.ModelUnavailable):
                    assets.download(spec, out, time.monotonic() + 10)
            self.assertFalse(out.exists())
            self.assertFalse(out.with_suffix(".bin.part").exists())
            with patch.object(assets.urllib.request, "build_opener") as factory:
                factory.return_value.open.return_value = Response(b"x" * len(content))
                with self.assertRaises(assets.ModelUnavailable):
                    assets.download(spec, out, time.monotonic() + 10)
            self.assertFalse(out.exists())

    def test_in_memory_download_verifies_before_returning(self):
        content = b"public-model-fixture"
        spec = ("https://github.com/x", len(content), hashlib.sha256(content).hexdigest())
        with patch.object(assets.urllib.request, "build_opener") as factory:
            factory.return_value.open.return_value = Response(content)
            self.assertEqual(assets.download_memory(spec, time.monotonic() + 10), content)
        for data in (b"bad-size", b"x" * len(content), content + b"oversized"):
            with patch.object(assets.urllib.request, "build_opener") as factory:
                factory.return_value.open.return_value = Response(data)
                with self.assertRaises(assets.ModelUnavailable):
                    assets.download_memory(spec, time.monotonic() + 10)

    def test_reject_untrusted_redirects(self):
        redirector = assets.RedirectOnlyOfficialAssets()
        for url in ["http://github.com/foo", "https://evil.example/x", "https://github.com.evil.example/x"]:
            with self.assertRaises(assets.ModelUnavailable):
                redirector.redirect_request(None, None, 302, "", {}, url)


if __name__ == "__main__":
    unittest.main()
