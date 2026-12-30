"""Fixed-stage diagnostics. No request values, URLs, credentials or exception messages."""
from contextlib import contextmanager
import json
import resource
import shutil
import sys
import tempfile

PHASES = frozenset({
    "ja_request", "en_request", "ja_init", "en_init", "ja_render", "en_render",
    "artifact_open", "artifact_copy", "artifact_verify", "artifact_publish",
    "asset_lock", "nemo_prepare", "nemo_archive_extract", "nemo_load_library",
    "nemo_load_ort", "nemo_open_jtalk", "nemo_create_synth", "nemo_load_model",
    "kokoro_prepare", "kokoro_import", "kokoro_create_session", "kokoro_create_tokenizer",
    "mp3_encode",
})


def log_phase(event, phase_name, exc=None):
    if phase_name not in PHASES or event not in {"start", "ok", "error"}:
        return
    try:
        # Linux ru_maxrss is KiB. No filesystem paths appear in the output.
        record = {
            "component": "pronunciation",
            "phase": phase_name,
            "event": event,
            "scratch_free_bytes": shutil.disk_usage(tempfile.gettempdir()).free,
            "peak_rss_kib": resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,
        }
        if exc is not None:
            record["exception_class"] = type(exc).__name__
            if exc.__cause__ is not None:
                record["cause_class"] = type(exc.__cause__).__name__
        print(json.dumps(record, separators=(",", ":")), file=sys.stderr, flush=True)
    except Exception:
        pass


@contextmanager
def phase(phase_name):
    log_phase("start", phase_name)
    try:
        yield
    except Exception as exc:
        log_phase("error", phase_name, exc)
        raise
    else:
        log_phase("ok", phase_name)
