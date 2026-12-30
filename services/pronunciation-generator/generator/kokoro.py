"""The same full-precision ONNX export and approved Bella style as the static bank."""
import io
import os
import re
from .assets import prepare_kokoro
from .audio import RATE, MAX_SECONDS, InvalidText, encode_pcm
from .diagnostics import phase

VOICE = "kokoro-bella-v3"
MAX_CHUNK_TOKENS = 100


class Bella:
    def __init__(self):
        # One vCPU and bounded ONNX chunk memory on Hobby. Keep the approved float32 model.
        os.environ["OPENBLAS_NUM_THREADS"] = "1"
        os.environ["OMP_NUM_THREADS"] = "1"
        os.environ["MKL_NUM_THREADS"] = "1"
        with phase("kokoro_import"):
            import onnxruntime as rt
            import numpy as np
            from kokoro_onnx.tokenizer import Tokenizer
        with phase("kokoro_prepare"):
            model, voices = prepare_kokoro()
        opts = rt.SessionOptions()
        opts.intra_op_num_threads = 1
        opts.inter_op_num_threads = 1
        opts.enable_cpu_mem_arena = False
        opts.enable_mem_pattern = False
        opts.log_severity_level = 3
        with phase("kokoro_create_session"):
            self.sess = rt.InferenceSession(model, sess_options=opts, providers=["CPUExecutionProvider"])
        del model
        with phase("kokoro_create_tokenizer"):
            # Exact same default vocabulary and eSpeakG2P path as Kokoro.from_session.
            self.tokenizer = Tokenizer()
            with np.load(io.BytesIO(voices), allow_pickle=False) as pack:
                self.voice_style = pack["af_bella"].copy()
        del voices
        inputs = {i.name: i.type for i in self.sess.get_inputs()}
        if inputs != {"input_ids": "tensor(int64)", "style": "tensor(float)", "speed": "tensor(float)"}:
            raise RuntimeError("unexpected Kokoro model inputs")

    def tokenize(self, text):
        phonemes = self.tokenizer.phonemize(text.replace("’", "'"), "en-us")
        return self.tokenizer.tokenize(phonemes)

    def chunks(self, text):
        # Use the whole sentence wherever safe. Prefer sentence/clause boundaries,
        # then split on words rather than clipping phonemes or changing the voice.
        full = self.tokenize(text)
        if len(full) <= MAX_CHUNK_TOKENS:
            if not full:
                raise InvalidText("no English pronunciation")
            return [full]
        chunks = []
        for clause in re.split(r"(?<=[.!?;:,])\s+", text):
            phrase = clause.strip()
            if not phrase:
                continue
            tokens = self.tokenize(phrase)
            if not tokens:
                continue
            if len(tokens) <= MAX_CHUNK_TOKENS:
                chunks.append(tokens)
                continue
            # Greedy grouping by word; a single unpronounceably long token is not truncated.
            buffer = ""
            for word in phrase.split():
                candidate = f"{buffer} {word}".strip()
                if len(self.tokenize(candidate)) > MAX_CHUNK_TOKENS:
                    if not buffer:
                        raise InvalidText("English word too long for pronunciation")
                    chunks.append(self.tokenize(buffer))
                    buffer = word
                    if len(self.tokenize(buffer)) > MAX_CHUNK_TOKENS:
                        raise InvalidText("English word too long for pronunciation")
                else:
                    buffer = candidate
            if buffer:
                chunks.append(self.tokenize(buffer))
        if not chunks or len(chunks) > 8 or any(not c or len(c) > MAX_CHUNK_TOKENS for c in chunks):
            raise InvalidText("English phrase too long for pronunciation")
        return chunks

    def render(self, text):
        import numpy as np
        samples = []
        total = 0
        for tokens in self.chunks(text):
            style = self.voice_style[len(tokens) - 1]
            audio = self.sess.run(None, {
                "input_ids": np.array([[0, *tokens, 0]], dtype=np.int64),
                "style": np.array(style, dtype=np.float32),
                "speed": np.array([.90], dtype=np.float32),
            })[0].squeeze()
            if audio.ndim != 1 or not np.isfinite(audio).all() or len(audio) < RATE * .1:
                raise InvalidText("English pronunciation unavailable")
            if np.abs(audio).max() < .02:
                raise InvalidText("English pronunciation unavailable")
            total += len(audio)
            if total > RATE * MAX_SECONDS:
                raise InvalidText("English pronunciation too long")
            if samples:
                samples.append(np.zeros(int(RATE * .12), dtype=np.float32))
            samples.append(audio)
        merged = np.concatenate(samples) if len(samples) > 1 else samples[0]
        pcm = np.clip(merged * 32767, -32768, 32767).astype("<i2").tobytes()
        with phase("mp3_encode"):
            return encode_pcm(pcm, artist="Kokoro / Bella")
