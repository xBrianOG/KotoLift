import io
import json
import os
import threading
import unittest
from unittest.mock import patch
from generator.http import make_app
from generator.audio import InvalidText

SECRET = "local-test-secret-only-" + "0" * 24


def invoke(app, body=None, raw=None, **changes):
    if raw is None:
        raw = json.dumps(body if body is not None else {"text": "Good morning.", "language": "en"}).encode("utf-8")
    environ = {
        "REQUEST_METHOD": "POST", "HTTP_AUTHORIZATION": "Bearer " + SECRET,
        "CONTENT_TYPE": "application/json", "CONTENT_LENGTH": str(len(raw)),
        "wsgi.input": io.BytesIO(raw),
    }
    environ.update(changes)
    seen = []
    result = b"".join(app(environ, lambda status, headers: seen.append((status, dict(headers)))))
    return seen[0][0], seen[0][1], result


class Engine:
    def __init__(self):
        self.seen = []

    def render(self, text):
        self.seen.append(text)
        if text == "invalid":
            raise InvalidText
        if text == "error":
            raise RuntimeError("PRIVATE TEXT SHOULD NOT LEAK")
        return b"ID3sample"


class AppTests(unittest.TestCase):
    def setUp(self):
        self.engine = Engine()
        self.creates = 0

        def create():
            self.creates += 1
            return self.engine
        self.app = make_app("en", create)
        self.environment = patch.dict(os.environ, {"PRONUNCIATION_GENERATOR_SECRET": SECRET})
        self.environment.start()

    def tearDown(self):
        self.environment.stop()

    def test_auth_fail_closed_before_model_or_body_read(self):
        status, _, _ = invoke(self.app, HTTP_AUTHORIZATION="Bearer wrong")
        self.assertTrue(status.startswith("401"))
        with patch.dict(os.environ, {"PRONUNCIATION_GENERATOR_SECRET": ""}):
            self.assertTrue(invoke(self.app)[0].startswith("503"))
        self.assertEqual(self.creates, 0)
        self.assertEqual(self.engine.seen, [])

    def test_success_and_warm_reuse(self):
        for text in ["Good morning.", "I am learning English!"]:
            status, headers, data = invoke(self.app, {"text": text, "language": "en"})
            self.assertEqual(status, "200 OK")
            self.assertEqual(headers["Content-Type"], "audio/mpeg")
            self.assertEqual(headers["X-Pronunciation-Voice"], "kokoro-bella-v3")
            self.assertIn("no-store", headers["Cache-Control"])
            self.assertEqual(data, b"ID3sample")
        self.assertEqual(self.creates, 1)
        self.assertEqual(len(self.engine.seen), 2)

    def test_invalid_args_never_start_model(self):
        for body in [
            [], {"text": "Hi", "language": "ja"}, {"text": "", "language": "en"},
            {"text": "a" * 241, "language": "en"}, {"text": "Hi\x00", "language": "en"},
            {"text": "!?!", "language": "en"},
            {"text": "Hi", "language": "en", "voice": "other"},
        ]:
            self.assertTrue(invoke(self.app, body)[0].startswith("400"), repr(body))
        self.assertTrue(invoke(self.app, raw=b"{bad JSON")[0].startswith("400"))
        self.assertTrue(invoke(self.app, raw=b"x" * 4097)[0].startswith("413"))
        self.assertTrue(invoke(self.app, CONTENT_LENGTH="bad")[0].startswith("411"))
        self.assertTrue(invoke(self.app, CONTENT_TYPE="text/plain")[0].startswith("415"))
        self.assertTrue(invoke(self.app, REQUEST_METHOD="GET")[0].startswith("405"))
        self.assertEqual(self.creates, 0)

    def test_failures_private_and_retryable(self):
        self.assertTrue(invoke(self.app, {"text": "invalid", "language": "en"})[0].startswith("422"))
        status, headers, result = invoke(self.app, {"text": "error", "language": "en"})
        self.assertTrue(status.startswith("503"))
        self.assertEqual(headers["Retry-After"], "10")
        self.assertNotIn(b"PRIVATE", result)
        self.assertEqual(json.loads(result)["error"], "generation_temporarily_unavailable")
        self.assertEqual(invoke(self.app)[0], "200 OK")

    def test_busy_rejects_concurrent_render(self):
        started, release = threading.Event(), threading.Event()

        def render(text):
            started.set()
            release.wait(5)
            return b"ID3sample"
        self.engine.render = render
        thread = threading.Thread(target=lambda: invoke(self.app))
        thread.start()
        self.assertTrue(started.wait(1))
        try:
            self.assertEqual(invoke(self.app)[0], "503 Service Unavailable")
        finally:
            release.set()
            thread.join(2)
        self.assertEqual(self.creates, 1)


if __name__ == "__main__":
    unittest.main()
