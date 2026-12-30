"""Run each language in its own process, just as on Vercel. Only synthetic strings."""
import argparse
import importlib.util
import json
import os
from pathlib import Path
import resource
import subprocess
import threading
import time
import urllib.request
from wsgiref.simple_server import make_server, WSGIRequestHandler

SAMPLES = {
    "ja": [
        "もったいない",
        "日本語を毎日勉強しています。",
        "毎朝、日本語の単語を覚えるために音声を聞いて、意味を考えて、分からない表現について辞書で調べてから例文を書きます。",
    ],
    "en": [
        "Good morning.",
        "I would like to order a cup of coffee, please.",
        "The museum is next to the library, and the train station is across the street. After lunch, we can visit the park, buy groceries, and take the bus back home.",
    ],
}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("language", choices=SAMPLES)
    parser.add_argument("--out", type=Path, required=True)
    arg = parser.parse_args()
    secret = "local-synthetic-test-" + "0" * 24
    os.environ["PRONUNCIATION_GENERATOR_SECRET"] = secret
    function_file = Path(__file__).resolve().parents[1] / "api" / f"pronunciation-generate-{arg.language}.py"
    spec = importlib.util.spec_from_file_location("vercel_function", function_file)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    class Quiet(WSGIRequestHandler):
        def log_message(self, format, *args):
            pass
    arg.out.mkdir(exist_ok=True, parents=True)
    with make_server("127.0.0.1", 0, module.app, handler_class=Quiet) as server:
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        base = f"http://127.0.0.1:{server.server_port}/api/pronunciation-generate-{arg.language}"
        try:
            for index, text in enumerate(SAMPLES[arg.language]):
                request = urllib.request.Request(
                    base, data=json.dumps({"text": text, "language": arg.language}).encode(),
                    headers={"Authorization": "Bearer " + secret, "Content-Type": "application/json"},
                )
                t, r = time.monotonic(), resource.getrusage(resource.RUSAGE_SELF)
                with urllib.request.urlopen(request, timeout=165) as response:
                    audio = response.read()
                    assert response.status == 200 and response.headers["Content-Type"] == "audio/mpeg"
                    assert response.headers["X-Pronunciation-Voice"]
                    print(f"{arg.language} {index}: {time.monotonic()-t:.2f}s wall, "
                          f"{resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024:.1f} MiB peak RSS, "
                          f"{len(audio)} bytes, {response.headers['X-Pronunciation-Voice']}", flush=True)
                output = arg.out / f"{arg.language}-{index}.mp3"
                output.write_bytes(audio)
                print(subprocess.check_output([
                    "ffprobe", "-v", "error", "-select_streams", "a:0", "-show_entries",
                    "stream=codec_name,sample_rate,channels:format=duration", "-of", "json", str(output),
                ]).decode().strip(), flush=True)
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
