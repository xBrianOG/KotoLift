#!/usr/bin/env python3
"""Verify complete course packs and direct decoded files; no synthesis or account access."""
import argparse
import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import zipfile

spec = importlib.util.spec_from_file_location("course_generator", Path(__file__).with_name("generate-course-pronunciation-batch.py"))
batch = importlib.util.module_from_spec(spec)
spec.loader.exec_module(batch)


def verify(root, require_direct=True):
    index = json.loads((root / "src/content/coursePronunciationIndex.json").read_text())
    assets = root / "public/assets"
    manifest = json.loads((assets / "course-pronunciation-v2-packs.json").read_text())
    assert set(index) == {"en", "ja"} and manifest["version"] == 2, "invalid manifest"
    expected = {}
    seen = set()
    for lang in batch.LANGS:
        for text, file in index[lang].items():
            assert text == batch.canonical(text) and file == batch.clip_name(text), "noncanonical phrase key"
            key = (lang, file)
            assert key not in expected, "clip key collision"
            expected[key] = text
    durations, bytes_total = [], 0
    counts = {lang: 0 for lang in batch.LANGS}
    with tempfile.TemporaryDirectory(prefix="sumi-course-qa-") as directory:
        for pack in manifest["packs"]:
            lang, file = pack["language"], pack["file"]
            assert lang in batch.LANGS and file.startswith(f"course-pronunciation-v2-{lang}-") and file.endswith(".zip"), "wrong pack name"
            path = assets / file
            assert path.stat().st_size == pack["bytes"] <= batch.PACK_MAX_BYTES, "zip size violation"
            assert batch.sha_file(path) == pack["sha256"], "zip digest mismatch"
            with zipfile.ZipFile(path) as archive:
                assert archive.testzip() is None and sorted(archive.namelist()) == sorted(pack["clips"]), "zip member mismatch"
                assert len(set(pack["clips"])) == len(pack["clips"]), "duplicate member"
                for member in pack["clips"]:
                    key = (lang, member)
                    assert key in expected and key not in seen, "unexpected or repeated clip"
                    data = archive.read(member)
                    direct = assets / "course-pronunciation-v2" / lang / member
                    if require_direct:
                        assert direct.read_bytes() == data, "direct clip differs from verified zip"
                        path_to_decode = direct
                    else:
                        path_to_decode = Path(directory) / member
                        path_to_decode.write_bytes(data)
                    stats = batch.verify_mp3(path_to_decode)
                    durations.append(stats["duration"])
                    bytes_total += stats["bytes"]
                    counts[lang] += 1
                    seen.add(key)
        assert seen == set(expected), "missing clips"
    result = {"decoded":counts,"clips":len(seen),"packs":len(manifest["packs"]),
              "largestPackBytes":max(p["bytes"] for p in manifest["packs"]) if manifest["packs"] else 0,
              "mp3Bytes":bytes_total,"minDuration":min(durations) if durations else 0,
              "maxDuration":max(durations) if durations else 0}
    print(json.dumps(result, indent=2))
    return result


if __name__ == "__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root",type=Path,required=True)
    parser.add_argument("--packs-only",action="store_true",help="verify zip audio without extracted direct directory")
    args=parser.parse_args()
    verify(args.root, not args.packs_only)
