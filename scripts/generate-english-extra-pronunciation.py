#!/usr/bin/env python3
"""Offline public-course pronunciation. Never connect to account data, paid APIs or external inference."""
import argparse
import array
import concurrent.futures
import contextlib
import hashlib
import io
import json
import math
import os
from pathlib import Path
import re
import socket
import stat
import subprocess
import sys
import tempfile
import threading
import time
import unicodedata
import urllib.parse
import urllib.request
import wave
import zipfile

MODEL_SHA = "beb0d1848dee9a49da392cc3df26958d46cfa35d321edf434f52949153f0df3a"
VOICES_SHA = "bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d"
NEMO_SHA = "c28722fe4af0f52907111317c8fc33471f3bf301209e365dc50ec417dd130d56"
VOICE_IDS = {"en": "kokoro-bella-v3", "ja": "voicevox-nemo-male1-v3"}
RECIPE = "english-course-v3-extra-bella-v1.0-fp32-ffmpeg-64kbps-v1"
PACK_MAX_BYTES = 750 * 1024
RATE = 24000
MAX_SEC = 40
LANGS = ("en", "ja")


def canonical(value):
    if not isinstance(value, str):
        raise ValueError("utterance must be a string")
    text = unicodedata.normalize("NFC", value).strip()
    if not text or len(text) > 500 or any(unicodedata.category(c).startswith("C") for c in text):
        raise ValueError("utterance must be 1–500 chars without control characters")
    return text


def static_v3_key(text):
    return re.sub(r"[。.!?！？]+$", "", unicodedata.normalize("NFKC", text).strip().lower().replace("’", "'")).strip()


def clip_name(text):
    return hashlib.sha256(text.encode("utf-8")).hexdigest()[:20] + ".mp3"


def sha_file(path):
    with open(path, "rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def must_verify(path, expected):
    if sha_file(path) != expected:
        raise ValueError(f"Local model asset failed pinned SHA-256: {path.name}")


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(json.dumps(value, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    os.replace(temporary, path)


def verify_mp3(path):
    # ffprobe verifies stream shape, ffmpeg decodes the entire clip (not just headers).
    raw = json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-select_streams", "a:0", "-show_entries",
        "stream=codec_name,sample_rate,channels:format=duration", "-of", "json", str(path),
    ]))
    stream = raw["streams"][0]
    duration = float(raw["format"]["duration"])
    if (
        stream["codec_name"] != "mp3" or stream["sample_rate"] != str(RATE)
        or stream["channels"] != 1 or not 0.18 < duration <= MAX_SEC + .2
        or not 1000 < path.stat().st_size < 350_000
    ):
        raise ValueError("Invalid generated MP3")
    decoded = subprocess.check_output([
        "ffmpeg", "-v", "error", "-xerror", "-threads", "1", "-i", str(path),
        "-f", "s16le", "-acodec", "pcm_s16le", "pipe:1",
    ])
    samples = array.array("h")
    samples.frombytes(decoded)
    if sys.byteorder != "little":
        samples.byteswap()
    # Full waveform must have actual voiced energy and enough samples.
    if not samples or max(map(abs, samples)) < 300 or sum(s * s for s in samples) / len(samples) < 400:
        raise ValueError("Silent or unusable decoded audio")
    return {"duration": round(duration, 3), "bytes": path.stat().st_size, "sha256": sha_file(path)}


def encode(wav, path, artist):
    subprocess.run([
        "ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-threads", "1",
        "-filter_threads", "1", "-i", "pipe:0", "-af",
        "loudnorm=I=-18:LRA=9:TP=-2", "-ar", str(RATE), "-ac", "1", "-b:a", "64k",
        "-metadata", "artist=" + artist, "-f", "mp3", str(path),
    ], input=wav, check=True, stdout=subprocess.DEVNULL, timeout=30)


def kana_key(text):
    # Convert hiragana readings to katakana. Ignore prosody markers and punctuation.
    result = []
    for c in unicodedata.normalize("NFKC", text):
        if "\u3041" <= c <= "\u3096":
            c = chr(ord(c) + 0x60)
        if "\u30a1" <= c <= "\u30ff" or c == "ー":
            result.append(c)
    # OpenJTalk may express long vowels as ー rather than the spelling オウ/エイ.
    # Modern standard Japanese merges ぢ/じ and づ/ず (and particle を/お).
    value = "".join(result).translate(str.maketrans({"ヂ":"ジ", "ヅ":"ズ", "ヲ":"オ"}))
    vowels = {"ア":"a","カ":"a","ガ":"a","サ":"a","ザ":"a","タ":"a","ダ":"a","ナ":"a","ハ":"a","バ":"a","パ":"a","マ":"a","ヤ":"a","ラ":"a","ワ":"a","ァ":"a","ャ":"a",
              "イ":"i","キ":"i","ギ":"i","シ":"i","ジ":"i","チ":"i","ヂ":"i","ニ":"i","ヒ":"i","ビ":"i","ピ":"i","ミ":"i","リ":"i","ィ":"i",
              "ウ":"u","ク":"u","グ":"u","ス":"u","ズ":"u","ツ":"u","ヅ":"u","ヌ":"u","フ":"u","ブ":"u","プ":"u","ム":"u","ユ":"u","ル":"u","ヴ":"u","ゥ":"u","ュ":"u",
              "エ":"e","ケ":"e","ゲ":"e","セ":"e","ゼ":"e","テ":"e","デ":"e","ネ":"e","ヘ":"e","ベ":"e","ペ":"e","メ":"e","レ":"e","ェ":"e",
              "オ":"o","コ":"o","ゴ":"o","ソ":"o","ゾ":"o","ト":"o","ド":"o","ノ":"o","ホ":"o","ボ":"o","ポ":"o","モ":"o","ヨ":"o","ロ":"o","ヲ":"o","ォ":"o","ョ":"o"}
    result = []
    prev = ""
    for c in value:
        vowel = vowels.get(prev)
        if c == "ー" and vowel:
            result.append({"a":"ア","i":"イ","u":"ウ","e":"エ","o":"オ"}[vowel])
        elif c == "ウ" and vowel == "o":
            result.append("オ")
        elif c == "イ" and vowel == "e":
            result.append("エ")
        else:
            result.append(c)
        prev = c
    return "".join(result)


def query_kana(query):
    return "".join(m["text"] for phrase in query["accent_phrases"] for m in phrase["moras"])


def check_nemo_dir(args):
    must_verify(args.nemo_archive, NEMO_SHA)
    # Validate all released regular files against the pinned archive before executing.
    with zipfile.ZipFile(args.nemo_archive) as z:
        for entry in z.infolist():
            if entry.is_dir():
                continue
            path = args.nemo_dir / entry.filename
            if stat.S_ISLNK(entry.external_attr >> 16):
                # Official archive contains a few relative library symlinks.
                expected = z.read(entry).decode("utf-8")
                if not path.is_symlink() or os.readlink(path) != expected or not path.resolve().is_relative_to(args.nemo_dir.resolve()):
                    raise ValueError("Local VOICEVOX engine symlink differs from release")
                continue
            if not path.is_file() or path.is_symlink() or path.stat().st_size != entry.file_size:
                raise ValueError("Local VOICEVOX engine files don't match verified release")
            with z.open(entry) as release_file, path.open("rb") as local_file:
                if hashlib.file_digest(release_file, "sha256").digest() != hashlib.file_digest(local_file, "sha256").digest():
                    raise ValueError("Local VOICEVOX engine file doesn't match release")
    if not os.access(args.nemo_dir / "run", os.X_OK):
        raise ValueError("Local VOICEVOX executable isn't executable")


class Nemo:
    def __init__(self, args):
        check_nemo_dir(args)
        self.temp = tempfile.TemporaryDirectory(prefix="sumi-course-nemo-")
        self.dir = Path(self.temp.name)
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        self.base = f"http://127.0.0.1:{port}"
        env = os.environ.copy()
        for key in ("XDG_DATA_HOME", "XDG_CONFIG_HOME", "XDG_CACHE_HOME"):
            directory = self.dir / key.lower()
            directory.mkdir()
            env[key] = str(directory)
        self.log = (self.dir / "engine.log").open("wb")
        self.process = subprocess.Popen(
            [str(args.nemo_dir / "run"), "--host", "127.0.0.1", "--port", str(port),
             "--cpu_num_threads", str(args.threads)],
            env=env, stdout=self.log, stderr=subprocess.STDOUT,
        )
        self.opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        try:
            for _ in range(120):
                if self.process.poll() is not None:
                    raise RuntimeError("local VOICEVOX engine stopped")
                try:
                    with self.opener.open(self.base + "/version", timeout=1) as response:
                        if json.loads(response.read()) == "0.26.0":
                            return
                except (OSError, ValueError):
                    pass
                time.sleep(.25)
            raise RuntimeError("local VOICEVOX engine didn't start")
        except Exception:
            self.close()
            raise

    def close(self):
        if self.process.poll() is None:
            self.process.terminate()
            try:
                self.process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                self.process.kill()
                self.process.wait()
        self.log.close()
        self.temp.cleanup()

    def post(self, path, params, body=b"", headers=None):
        with self.opener.open(urllib.request.Request(
            self.base + path + "?" + urllib.parse.urlencode(params), data=body, headers=headers or {}
        ), timeout=90) as response:
            return response.read()

    def query(self, text):
        return json.loads(self.post("/audio_query", {"text": text, "speaker": 10001}))

    def render(self, text, reading, path):
        # Prefer natural kanji-context accent; verify standalone authored reading
        # and fix ambiguous readings by synthesizing the exact intended kana.
        spoken = text
        query = self.query(text)
        kana = query_kana(query)
        if reading and kana_key(kana) != kana_key(reading):
            spoken = reading
            query = self.query(reading)
            kana = query_kana(query)
            if kana_key(kana) != kana_key(reading):
                raise ValueError(f"engine reading disagrees with authored kana: {reading!r} vs {kana!r}")
        if not query["accent_phrases"] or not kana:
            raise ValueError("no phonemization")
        query.update(speedScale=.82, prePhonemeLength=.1, postPhonemeLength=.15, outputSamplingRate=RATE)
        wav = self.post("/synthesis", {"speaker": 10001}, json.dumps(query).encode(), {"Content-Type":"application/json"})
        with wave.open(io.BytesIO(wav), "rb") as wrapper:
            if wrapper.getframerate() != RATE or wrapper.getnchannels() != 1 or wrapper.getsampwidth() != 2:
                raise ValueError("unexpected WAV")
            if not .18 < wrapper.getnframes() / RATE < MAX_SEC:
                raise ValueError("pronunciation duration outside bounds")
        encode(wav, path, "VOICEVOX Nemo")
        return {"source": "generated", "spoken": spoken, "kana": kana}


class Bella:
    def __init__(self, args):
        must_verify(args.kokoro_model, MODEL_SHA)
        must_verify(args.kokoro_voices, VOICES_SHA)
        import onnxruntime as rt
        from kokoro_onnx import Kokoro
        opts = rt.SessionOptions()
        opts.intra_op_num_threads = args.threads
        opts.inter_op_num_threads = 1
        opts.enable_cpu_mem_arena = False
        opts.enable_mem_pattern = False
        self.model = Kokoro.from_session(rt.InferenceSession(str(args.kokoro_model), sess_options=opts, providers=["CPUExecutionProvider"]), str(args.kokoro_voices))
        assert {i.name:i.type for i in self.model.sess.get_inputs()} == {"input_ids":"tensor(int64)","style":"tensor(float)","speed":"tensor(float)"}
        # eSpeak phonemization has process-global native state; serialize that
        # operation only. ONNX InferenceSession.run is thread-safe, and the
        # approved style array is immutable for all parallel local renders.
        self.phoneme_lock = threading.Lock()
        self.style = self.model.get_voice_style("af_bella").copy()

    def close(self):
        pass

    def tokenize(self, text):
        with self.phoneme_lock:
            phonemes = self.model.tokenizer.phonemize(text.replace("’", "'"), "en-us")
            if not phonemes or set(phonemes)-set(self.model.tokenizer.vocab):
                raise ValueError("untranslated/empty phonemes")
            return self.model.tokenizer.tokenize(phonemes)

    def chunks(self, text):
        # Preserve sentence punctuation and split on word boundaries only when needed.
        def split_clause(clause):
            tokens = self.tokenize(clause)
            if len(tokens) <= 100:
                return [tokens] if tokens else []
            pieces, buff = [], ""
            for word in clause.split():
                proposed = f"{buff} {word}".strip()
                if len(self.tokenize(proposed)) > 100:
                    if not buff:
                        raise ValueError("unpronounceably long English word")
                    pieces.append(self.tokenize(buff))
                    buff = word
                else:
                    buff = proposed
            if buff:
                pieces.append(self.tokenize(buff))
            return pieces
        all_tokens = self.tokenize(text)
        if 0 < len(all_tokens) <= 100:
            return [all_tokens]
        return [chunk for clause in re.split(r"(?<=[.!?;:,])\s+", text) for chunk in split_clause(clause)]

    def render(self, text, reading, path):
        import numpy as np
        samples = []
        if reading:
            if set(reading)-set(self.model.tokenizer.vocab):
                raise ValueError("reviewed phonemes are outside the approved model vocabulary")
            chunks = [self.model.tokenizer.tokenize(reading)]
        else:
            chunks = self.chunks(text)
        if not chunks or any(not 0 < len(c) <= 100 for c in chunks):
            raise ValueError("unpronounceable English text")
        for tokens in chunks:
            style = self.style[len(tokens)-1]
            audio = self.model.sess.run(None, {
                "input_ids": np.array([[0, *tokens, 0]], dtype=np.int64),
                "style": np.array(style, dtype=np.float32),
                "speed": np.array([.90], dtype=np.float32),
            })[0].squeeze()
            if audio.ndim != 1 or not np.isfinite(audio).all() or len(audio) < RATE * .1 or np.abs(audio).max() < .02:
                raise ValueError("silent or invalid pronunciation")
            if samples:
                samples.append(np.zeros(int(RATE * .12), dtype=np.float32))
            samples.append(audio)
        audio = np.concatenate(samples) if len(samples) > 1 else samples[0]
        if len(audio) > RATE * MAX_SEC:
            raise ValueError("English pronunciation too long")
        data = io.BytesIO()
        with wave.open(data, "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(RATE)
            w.writeframes(np.clip(audio * 32767, -32768, 32767).astype("<i2").tobytes())
        encode(data.getvalue(), path, "Kokoro v1.0 Bella")
        return {"source": "generated", "spoken": text, "phonemeOverride": reading}


def existing_reuse(base, v3_base=None):
    """Reuse exact text with verified original public provenance, never guessed aliases."""
    reuse = {"en": {}, "ja": {}}
    if not base:
        return reuse
    history = v3_base or base
    src = history / "scripts/pronunciation-source.cjs"
    if src.is_file():
        public_texts = json.loads(subprocess.check_output(["node", str(src)], cwd=history))
        index = json.loads((history / "src/content/pronunciationBankIndex.json").read_text())
        live_index = json.loads((base / "src/content/pronunciationBankIndex.json").read_text())
        for lang in LANGS:
            seen = set()
            archive = history / f"public/assets/pronunciation-{lang}-v3.zip"
            live_archive = base / f"public/assets/pronunciation-{lang}-v3.zip"
            if (
                index[lang] != live_index[lang] or sha_file(archive) != sha_file(live_archive)
                or set(static_v3_key(value) for value in public_texts[lang]) != set(index[lang])
            ):
                continue
            for value in public_texts[lang]:
                text = canonical(value)
                key = static_v3_key(value)
                if key in seen:
                    continue
                seen.add(key)
                if key in index[lang]:
                    reuse[lang][text] = ("static-v3", archive, index[lang][key], None)
    # First 20 vocabulary direct files have exact ID/text in original authored
    # source. Expanded and Wave2 packs have explicit digest manifests.
    catalogue = base / "src/content/courseCatalog.ts"
    if catalogue.is_file():
        for key, utterance in re.findall(r"word\('([a-z-]+)', '([^']+)',", catalogue.read_text()):
            path = base / f"public/assets/course-pronunciation-v1/work-{key}.mp3"
            if path.is_file():
                reuse["en"].setdefault(canonical(utterance), ("course-v1", path, None, None))
    asset_dir = base / "public/assets"
    expansion_source = base / "src/content/englishCurriculumExpansion.ts"
    expansion_meta = base / "src/content/coursePronunciationPacks.json"
    if expansion_source.is_file() and expansion_meta.is_file():
        texts = {
            "work-" + match[0] + ".mp3": canonical(match[1])
            for match in re.findall(r"^\s*\['([a-z-]+)','([^']+)','/[^']+/',", expansion_source.read_text(), flags=re.M)
        }
        for pack, rows in json.loads(expansion_meta.read_text()).items():
            for member, digest in rows.items():
                if member in texts:
                    reuse["en"].setdefault(texts[member], ("course-en-expansion", asset_dir / pack, member, digest))
    wave_entries = base / "src/content/englishWave2AudioEntries.json"
    wave_packs = base / "src/content/englishWave2AudioPacks.json"
    if wave_entries.is_file() and wave_packs.is_file():
        texts = {entry["file"]: canonical(entry["text"]) for entry in json.loads(wave_entries.read_text())}
        for pack, rows in json.loads(wave_packs.read_text()).items():
            for member, digest in rows.items():
                if member in texts:
                    reuse["en"].setdefault(texts[member], ("course-en-wave2", asset_dir / pack, member, digest))
    return reuse


def render_clip(task, engine, reuse, working):
    language, text, reading, override = task
    out = working / "clips" / language / clip_name(text)
    out.parent.mkdir(parents=True, exist_ok=True)
    pending = out.with_suffix(".partial.mp3")
    try:
        # A reading override is a specific pedagogical target; do not use a clip
        # without an auditable matching query when a reading was supplied.
        if not reading and not override and text in reuse[language]:
            source, path, member, expected_sha = reuse[language][text]
            if member:
                with zipfile.ZipFile(path) as archive:
                    data = archive.read(member)
            else:
                data = path.read_bytes()
            if expected_sha and hashlib.sha256(data).hexdigest() != expected_sha:
                raise ValueError("existing authored clip digest differs from release manifest")
            pending.write_bytes(data)
            details = {"source": source, "spoken": text}
        else:
            details = engine.render(override or text, reading, pending)
        verified = verify_mp3(pending)
        os.replace(pending, out)
        return {**details, **verified, "file": out.name, "recipe": RECIPE, "reading": reading, "override": override}
    finally:
        pending.unlink(missing_ok=True)


def package(working, release, manifest):
    asset = release / "public/assets"
    asset.mkdir(parents=True, exist_ok=True)
    pack_entries = []
    for lang in LANGS:
        files = sorted(set(manifest[lang].values()))
        groups, current, estimated = [], [], 22
        for filename in files:
            path = working / "clips" / lang / filename
            # ZIP_STORED local+central directory header exact overhead (30+46+2*n).
            addition = path.stat().st_size + 76 + 2 * len(filename.encode("utf-8"))
            if current and estimated + addition > PACK_MAX_BYTES:
                groups.append(current)
                current, estimated = [], 22
            if estimated + addition > PACK_MAX_BYTES:
                raise ValueError("one clip exceeds ZIP size cap")
            current.append(filename)
            estimated += addition
        if current:
            groups.append(current)
        for part, names in enumerate(groups, 1):
            filename = f"course-pronunciation-v3-extra-{lang}-{part:03d}.zip"
            target = asset / filename
            pending = target.with_suffix(".partial.zip")
            with zipfile.ZipFile(pending, "w", compression=zipfile.ZIP_STORED) as archive:
                for name in names:
                    info = zipfile.ZipInfo(name, date_time=(2020,1,1,0,0,0))
                    info.compress_type = zipfile.ZIP_STORED
                    info.external_attr = 0o644 << 16
                    archive.writestr(info, (working / "clips" / lang / name).read_bytes())
            if pending.stat().st_size > PACK_MAX_BYTES:
                raise ValueError("archive limit exceeded")
            with zipfile.ZipFile(pending) as archive:
                if archive.testzip() is not None or sorted(archive.namelist()) != names:
                    raise ValueError("archive verification failed")
            os.replace(pending, target)
            pack_entries.append({"language": lang, "file": filename, "bytes": target.stat().st_size,
                                 "sha256": sha_file(target), "clips": names})
    # Remove only prior versioned package outputs in the isolated release dir.
    expected = {p["file"] for p in pack_entries}
    for path in asset.glob("course-pronunciation-v3-extra-??-???.zip"):
        if path.name not in expected:
            path.unlink()
    write_json(release / "src/content/englishCoursePronunciationExtraIndex.json", {"en": manifest["en"]})
    write_json(asset / "course-pronunciation-v3-extra-packs.json", {"version": 3, "packs": pack_entries})
    (asset / "course-pronunciation-v3-extra-credits.txt").write_text(
        "Sumitomo Benkyō supplemental English pronunciation (synthetic reference audio)\n\n"
        "English: Kokoro v1.0 Bella af_bella, full-precision ONNX, speed .90, Apache 2.0 weights.\n"
        "https://huggingface.co/hexgrad/Kokoro-82M\n"
        "https://github.com/thewh1teagle/kokoro-onnx\n"
        "24kHz mono MP3, 64kbps, offline model synthesis from original authored public learning material.\n"
        "No user card text, external inference, paid API, or live device speech fallback.\n",
        encoding="utf-8",
    )
    return pack_entries


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument("--work", type=Path, required=True, help="isolated resumable working folder")
    parser.add_argument("--release", type=Path, required=True, help="isolated release staging folder")
    parser.add_argument("--base", type=Path, help="existing checkout for read-only exact clip reuse")
    parser.add_argument("--v3-base", type=Path, help="optional original v3 source snapshot; must match base archive/index hashes")
    parser.add_argument("--nemo-dir", type=Path, default=Path("/tmp/sumi-voice-comparison/nemo"))
    parser.add_argument("--nemo-archive", type=Path, default=Path("/tmp/sumi-voice-comparison/nemo.vvpp"))
    parser.add_argument("--kokoro-model", type=Path, default=Path("/tmp/sumi-kokoro/kokoro.onnx"))
    parser.add_argument("--kokoro-voices", type=Path, default=Path("/tmp/sumi-kokoro/voices.bin"))
    parser.add_argument("--threads", type=int, default=2)
    parser.add_argument("--jobs", type=int, default=2, help="simultaneous local-engine renders; EN tokenizer serialized")
    parser.add_argument("--sentences-first", action="store_true", help="generate Japanese sentences while vocabulary readings are prepared; do not publish partial manifest")
    args = parser.parse_args()
    if not 1 <= args.threads <= 4 or not 1 <= args.jobs <= 3:
        raise ValueError("bounded local concurrency required")
    data = json.loads(args.input.read_text())
    if not isinstance(data, dict) or set(data) - {"en","ja","readings","spokenOverrides","phonemeOverrides"}:
        raise ValueError("expected en/ja arrays, optional Japanese readings mapping")
    readings = {canonical(k): canonical(v) for k,v in data.get("readings",{}).items()}
    phonemes = {canonical(k): canonical(v) for k,v in data.get("phonemeOverrides",{}).items()}
    overrides = {canonical(k): canonical(v) for k,v in data.get("spokenOverrides",{}).items()}
    targets = {lang: list(dict.fromkeys(canonical(text) for text in data.get(lang, []))) for lang in LANGS}
    if targets["ja"]:
        raise ValueError("the supplemental English bank must not alter Japanese audio")
    if set(phonemes) - set(targets["en"]):
        raise ValueError("phoneme override contains text absent from English utterances")
    if set(overrides) - set(targets["ja"]):
        raise ValueError("spoken override contains text absent from Japanese utterances")
    if set(readings) - set(targets["ja"]):
        raise ValueError("reading contains text absent from Japanese utterances")
    indexes = {lang:{text:clip_name(text) for text in targets[lang]} for lang in LANGS}
    if any(len(set(entries.values())) != len(entries) for entries in indexes.values()):
        raise RuntimeError("clip hash collision")
    args.work.mkdir(parents=True, exist_ok=True)
    state_path = args.work / "checked-clips.json"
    previous = json.loads(state_path.read_text()) if state_path.exists() else {lang:{} for lang in LANGS}
    reuse = existing_reuse(args.base, args.v3_base)
    counts = {"resumed": 0, "generated": 0, "reused": 0}
    errors = []
    for language in LANGS:
        todo = []
        texts = targets[language]
        if args.sentences_first:
            texts = [text for text in texts if language == "ja" and len(text) > 6 and re.search(r"[。！？!?]", text)]
        for text in texts:
            # Course reading annotations are orthographic, not phonetic:
            # original full sentence preserves particles (は/へ/を) and intonation.
            # Standalone lexemes use authored readings to resolve ambiguous kanji.
            reading = readings.get(text) if language == "ja" and not re.search(r"[。！？!?、，,.;:：\s]",text) else phonemes.get(text) if language == "en" else None
            override = overrides.get(text) if language == "ja" else None
            value = previous[language].get(text)
            clip = args.work / "clips" / language / clip_name(text)
            if (
                value and value.get("recipe") == RECIPE and value.get("reading") == reading and value.get("override") == override
                and clip.is_file() and sha_file(clip) == value.get("sha256")
            ):
                try:
                    verify_mp3(clip)
                    counts["resumed"] += 1
                    continue
                except Exception:
                    pass
            todo.append((language, text, reading, override))
        if not todo:
            continue
        model_required = any(reading or override or text not in reuse[language] for _,text,reading,override in todo)
        engine = (Nemo(args) if language == "ja" else Bella(args)) if model_required else None
        try:
            with concurrent.futures.ThreadPoolExecutor(max_workers=args.jobs) as pool:
                tasks = {pool.submit(render_clip, task, engine, reuse, args.work):task for task in todo}
                for number, future in enumerate(concurrent.futures.as_completed(tasks), 1):
                    _, text, _, _ = tasks[future]
                    try:
                        value = future.result()
                        previous[language][text] = value
                        write_json(state_path, previous)
                        counts["generated" if value["source"] == "generated" else "reused"] += 1
                        print(f"{language} {number}/{len(todo)} {value['source']} {value['duration']:.3f}s | {text}", flush=True)
                    except Exception as exc:
                        print(f"FAILED {language} {text!r}: {type(exc).__name__}: {exc}", file=sys.stderr, flush=True)
                        errors.append((language, text, type(exc).__name__))
        finally:
            if engine:
                engine.close()
    if errors:
        write_json(args.work / "failed.json", errors)
        raise SystemExit(f"{len(errors)} failed clips; no package emitted. Fix/retry; successful clips will resume.")
    (args.work / "failed.json").unlink(missing_ok=True)
    if not args.sentences_first:
        pack_entries = package(args.work, args.release, indexes)
        print(f"PACKAGED {len(pack_entries)} ZIPs, all <= {PACK_MAX_BYTES} bytes", flush=True)
    print(json.dumps({"counts": counts, "utterances": {lang:len(targets[lang]) for lang in LANGS}}, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
