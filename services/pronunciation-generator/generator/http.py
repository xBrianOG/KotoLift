"""A small fail-closed server-to-server WSGI function. No consumer authentication here."""
import hmac
import json
import os
import threading
import unicodedata
from .audio import InvalidText
from .diagnostics import phase

MAX_TEXT_CHARS = 240
MAX_BODY_BYTES = 4096
SUPPORTED = {"ja": "voicevox-nemo-male1-v3", "en": "kokoro-bella-v3"}


def response(start_response, status, payload, content_type="application/json; charset=utf-8", extra=()):
    if isinstance(payload, dict):
        payload = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    headers = [
        ("Content-Type", content_type),
        ("Content-Length", str(len(payload))),
        ("Cache-Control", "private, no-store, max-age=0"),
        ("X-Content-Type-Options", "nosniff"),
        *extra,
    ]
    start_response(status, headers)
    return [payload]


def make_app(language, create_engine):
    if language not in SUPPORTED:
        raise ValueError("invalid configured language")
    # Warm model reuse; serialize inference, never serialize user text to disk/cache.
    lock = threading.Lock()
    engine = None

    def app(environ, start_response):
        nonlocal engine
        fail = lambda status, error, extra=(): response(start_response, status, {"error": error}, extra=extra)
        if environ.get("REQUEST_METHOD", "") != "POST":
            return fail("405 Method Not Allowed", "method_not_allowed", (("Allow", "POST"),))
        secret = os.environ.get("PRONUNCIATION_GENERATOR_SECRET", "")
        if len(secret) < 32:
            return fail("503 Service Unavailable", "generator_not_configured")
        auth = environ.get("HTTP_AUTHORIZATION", "")
        # Byte comparison handles malformed/non-ASCII headers safely.
        if not hmac.compare_digest(auth.encode("utf-8"), ("Bearer " + secret).encode("utf-8")):
            return fail("401 Unauthorized", "unauthorized")
        if environ.get("CONTENT_TYPE", "").split(";", 1)[0].strip().lower() != "application/json":
            return fail("415 Unsupported Media Type", "json_required")
        try:
            length = int(environ.get("CONTENT_LENGTH", ""))
        except (ValueError, TypeError):
            return fail("411 Length Required", "length_required")
        if not 0 < length <= MAX_BODY_BYTES:
            return fail("413 Payload Too Large", "body_size_limit")
        try:
            encoded = environ["wsgi.input"].read(length)
            if len(encoded) != length:
                raise ValueError
            body = json.loads(encoded.decode("utf-8"))
            if not isinstance(body, dict) or set(body) != {"text", "language"} or body["language"] != language:
                raise ValueError
            raw = body["text"]
            if not isinstance(raw, str) or not 1 <= len(raw) <= MAX_TEXT_CHARS:
                raise ValueError
            text = unicodedata.normalize("NFC", raw).strip()
            if not 1 <= len(text) <= MAX_TEXT_CHARS or any(unicodedata.category(c).startswith("C") for c in text):
                raise ValueError
            if not any(c.isalpha() or c.isdigit() for c in text):
                raise ValueError
        except (ValueError, TypeError, UnicodeError, KeyError):
            return fail("400 Bad Request", "invalid_text_or_language")
        if not lock.acquire(blocking=False):
            return fail("503 Service Unavailable", "generator_busy", (("Retry-After", "10"),))
        try:
            if engine is None:
                with phase(language + "_init"):
                    engine = create_engine()
            with phase(language + "_render"):
                audio = engine.render(text)
            return response(start_response, "200 OK", audio, "audio/mpeg",
                            (("X-Pronunciation-Voice", SUPPORTED[language]),))
        except InvalidText:
            return fail("422 Unprocessable Entity", "pronunciation_unavailable_for_text")
        except Exception:
            # No exception/message/request-body logging (private vocabulary).
            return fail("503 Service Unavailable", "generation_temporarily_unavailable",
                        (("Retry-After", "10"),))
        finally:
            lock.release()

    return app
