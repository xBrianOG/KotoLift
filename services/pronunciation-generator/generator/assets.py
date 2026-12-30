"""Receive only pinned public model artifacts; never send card data to a model vendor."""
from contextlib import contextmanager
import fcntl
import hashlib
import io
import os
from pathlib import Path, PurePosixPath
import shutil
import stat
import tempfile
import time
import urllib.parse
import urllib.request
import zipfile
from .diagnostics import phase

NEMO = (
    "https://github.com/VOICEVOX/voicevox_nemo_engine/releases/download/0.26.0/voicevox_engine-linux-cpu-x64-0.26.0.vvpp",
    166_503_414,
    "c28722fe4af0f52907111317c8fc33471f3bf301209e365dc50ec417dd130d56",
)
KOKORO_MODEL = (
    "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/kokoro-v1.0.onnx",
    325_505_369,
    "beb0d1848dee9a49da392cc3df26958d46cfa35d321edf434f52949153f0df3a",
)
KOKORO_VOICES = (
    "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/voices-v1.0.bin",
    28_214_398,
    "bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d",
)
DICT = "engine_internal/pyopenjtalk/open_jtalk_dic_utf_8-1.11"
NEMO_FILES = {
    "libvoicevox_core.so",
    "libvoicevox_onnxruntime.so",
    "model/n0.vvm",
    *(f"{DICT}/{name}" for name in (
        "COPYING", "char.bin", "left-id.def", "matrix.bin", "pos-id.def",
        "rewrite.def", "right-id.def", "sys.dic", "unk.dic",
    )),
}
NEMO_EXTRACTED_BYTES = 208_767_637
TRUSTED_DOWNLOAD_HOSTS = {"github.com", "release-assets.githubusercontent.com", "objects.githubusercontent.com"}
CACHE_ROOT = Path(tempfile.gettempdir()) / "sumitomo-voice-models-v3"
# Asset identities are chosen by code, not by HTTP clients.
class ModelUnavailable(RuntimeError):
    pass


class RedirectOnlyOfficialAssets(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        parsed = urllib.parse.urlsplit(newurl)
        if parsed.scheme != "https" or parsed.hostname not in TRUSTED_DOWNLOAD_HOSTS:
            raise ModelUnavailable("unexpected model artifact redirect")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def verified_file(path, spec):
    if not path.is_file() or path.stat().st_size != spec[1]:
        return False
    with path.open("rb") as source:
        return hashlib.file_digest(source, "sha256").hexdigest() == spec[2]


def download(spec, destination, deadline):
    """Bound downloads by length, SHA-256, elapsed time and trusted redirect hosts."""
    url, size, expected_hash = spec
    destination.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    part = destination.with_suffix(destination.suffix + ".part")
    if part.exists():
        part.unlink()
    opener = urllib.request.build_opener(RedirectOnlyOfficialAssets())
    request = urllib.request.Request(url, headers={
        "User-Agent": "Sumitomo-Benkyo-pronunciation-models/1",
        "Accept-Encoding": "identity",
        "Cache-Control": "no-cache",
    })
    try:
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            raise ModelUnavailable("model download deadline")
        h = hashlib.sha256()
        total = 0
        with phase("artifact_open"):
            source = opener.open(request, timeout=min(20, remaining))
        with source, part.open("xb") as target, phase("artifact_copy"):
            # Even without Content-Length, the read loop enforces the exact bound.
            if source.headers.get("Content-Length", str(size)) != str(size):
                raise ModelUnavailable("unexpected model artifact size")
            while chunk := source.read(1024 * 1024):
                if time.monotonic() > deadline:
                    raise ModelUnavailable("model download deadline")
                total += len(chunk)
                if total > size:
                    raise ModelUnavailable("model artifact too large")
                h.update(chunk)
                target.write(chunk)
        with phase("artifact_verify"):
            if total != size or h.hexdigest() != expected_hash:
                raise ModelUnavailable("model artifact verification failed")
        with phase("artifact_publish"):
            os.replace(part, destination)
    except Exception as exc:
        # Keep internal error details (URLs, traces) out of endpoint responses.
        if part.exists():
            part.unlink()
        raise ModelUnavailable("could not load verified model artifact") from exc


def download_memory(spec, deadline):
    """Load a verified public asset into memory, avoiding a duplicate scratch-file copy."""
    url, size, expected_hash = spec
    opener = urllib.request.build_opener(RedirectOnlyOfficialAssets())
    request = urllib.request.Request(url, headers={
        "User-Agent": "Sumitomo-Benkyo-pronunciation-models/1",
        "Accept-Encoding": "identity",
        "Cache-Control": "no-cache",
    })
    try:
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            raise ModelUnavailable("model download deadline")
        h = hashlib.sha256()
        total = 0
        with phase("artifact_open"):
            source = opener.open(request, timeout=min(20, remaining))
        # BytesIO returns immutable bytes with no second on-disk artifact.
        with source, io.BytesIO() as data, phase("artifact_copy"):
            if source.headers.get("Content-Length", str(size)) != str(size):
                raise ModelUnavailable("unexpected model artifact size")
            while chunk := source.read(1024 * 1024):
                if time.monotonic() > deadline:
                    raise ModelUnavailable("model download deadline")
                total += len(chunk)
                if total > size:
                    raise ModelUnavailable("model artifact too large")
                h.update(chunk)
                data.write(chunk)
            with phase("artifact_verify"):
                if total != size or h.hexdigest() != expected_hash:
                    raise ModelUnavailable("model artifact verification failed")
            return data.getvalue()
    except Exception as exc:
        raise ModelUnavailable("could not load verified model artifact") from exc


@contextmanager
def asset_lock(language):
    CACHE_ROOT.mkdir(mode=0o700, parents=True, exist_ok=True)
    with (CACHE_ROOT / f"{language}.lock").open("a+b") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError as exc:
            raise ModelUnavailable("another worker is preparing this model") from exc
        yield
        fcntl.flock(lock, fcntl.LOCK_UN)


def extract_nemo(archive, target):
    """Extract only the known core/runtime/dictionary, never arbitrary archive members."""
    with zipfile.ZipFile(archive) as source:
        infos = [i for i in source.infolist() if i.filename in NEMO_FILES]
        if len(infos) != len(NEMO_FILES) or {i.filename for i in infos} != NEMO_FILES:
            raise ModelUnavailable("unexpected model archive contents")
        if sum(i.file_size for i in infos) != NEMO_EXTRACTED_BYTES:
            raise ModelUnavailable("unexpected model archive expansion")
        for info in infos:
            relative = PurePosixPath(info.filename)
            if relative.is_absolute() or ".." in relative.parts or stat.S_ISLNK(info.external_attr >> 16):
                raise ModelUnavailable("invalid model archive path")
            destination = target / relative
            destination.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
            with source.open(info) as inp, destination.open("xb") as out:
                shutil.copyfileobj(inp, out, length=1024 * 1024)
            if destination.stat().st_size != info.file_size:
                raise ModelUnavailable("truncated model archive entry")


def prepare_nemo():
    # Local-only escape hatch for already verified test artifacts; never use in Vercel.
    if not os.environ.get("VERCEL") and (local_dir := os.environ.get("PRONUNCIATION_TEST_NEMO_DIR")):
        return Path(local_dir)
    target = CACHE_ROOT / "nemo-core-0.17.0"
    with asset_lock("ja"):
        marker = target / ".verified"
        if marker.is_file() and marker.read_text() == NEMO[2] and all((target / name).is_file() for name in NEMO_FILES):
            return target
        temporary = CACHE_ROOT / "nemo-extract.partial"
        archive = CACHE_ROOT / "nemo-0.26.0.vvpp"
        # Remove stale duplicate archive from an older worker version if present.
        archive.unlink(missing_ok=True)
        # Clean up only the artifacts owned by this model cache.
        for directory in (target, temporary):
            if directory.exists():
                shutil.rmtree(directory)
        try:
            # Vercel's Python runtime itself may install dependencies in /tmp.
            # Keep safety headroom, and fail closed before doing any network work
            # if this instance cannot fit the extracted working set.
            if shutil.disk_usage(CACHE_ROOT).free < NEMO_EXTRACTED_BYTES + 20_000_000:
                raise ModelUnavailable("insufficient model working space")
            archive_bytes = download_memory(NEMO, time.monotonic() + 85)
            temporary.mkdir(mode=0o700)
            with phase("nemo_archive_extract"):
                with io.BytesIO(archive_bytes) as archive_content:
                    extract_nemo(archive_content, temporary)
            del archive_bytes
            (temporary / ".verified").write_text(NEMO[2])
            os.replace(temporary, target)
            return target
        finally:
            archive.unlink(missing_ok=True)
            if temporary.exists():
                shutil.rmtree(temporary)


def prepare_kokoro():
    if not os.environ.get("VERCEL") and (model := os.environ.get("PRONUNCIATION_TEST_KOKORO_MODEL")):
        return Path(model).read_bytes(), Path(os.environ["PRONUNCIATION_TEST_KOKORO_VOICES"]).read_bytes()
    # Full precision ONNX is retained by its in-memory session, not scratch.
    # Each function instance already stores Python dependencies in /tmp on some hosts.
    # Do NOT persist the 353.7MB models on top of that runtime scratch footprint.
    deadline = time.monotonic() + 100
    with asset_lock("en"):
        old = CACHE_ROOT / "kokoro-v1.0"
        if old.exists():
            shutil.rmtree(old)
        return download_memory(KOKORO_MODEL, deadline), download_memory(KOKORO_VOICES, deadline)
