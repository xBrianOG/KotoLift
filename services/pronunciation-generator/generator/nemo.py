"""Use the exact approved VOICEVOX Nemo model and its official C ABI."""
import ctypes as C
import json
import os
from .assets import prepare_nemo, DICT
from .audio import InvalidText, encode_pcm, read_pcm
from .diagnostics import phase

STYLE_ID = 10001
VOICE = "voicevox-nemo-male1-v3"

P = C.c_void_p
Pp = C.POINTER(P)
S = C.c_char_p
U = C.c_uint32
Z = C.c_size_t
I = C.c_int


class OrtOptions(C.Structure):
    _fields_ = [("filename", C.c_char_p)]


class InitOptions(C.Structure):
    _fields_ = [("acceleration_mode", C.c_int), ("cpu_num_threads", C.c_uint16)]


class ModelOptions(C.Structure):
    _fields_ = [("on_existing", C.c_int)]


class SynthOptions(C.Structure):
    _fields_ = [("enable_interrogative_upspeak", C.c_bool)]


class Nemo:
    def __init__(self):
        # Do not let native engine debug/error logs print card contents.
        os.environ["RUST_LOG"] = "off"
        with phase("nemo_prepare"):
            root = prepare_nemo()
        with phase("nemo_load_library"):
            self.lib = C.CDLL(str(root / "libvoicevox_core.so"))
            if self.fn("get_version", [], S)() != b"0.17.0":
                raise RuntimeError("unexpected VOICEVOX core version")
        ort, jtalk, self._synth, model = P(), P(), P(), P()
        opts = self.fn("make_default_load_onnxruntime_options", [], OrtOptions)()
        opts.filename = os.fsencode(root / "libvoicevox_onnxruntime.so")
        with phase("nemo_load_ort"):
            self.call("onnxruntime_load_once", [OrtOptions, Pp], opts, C.byref(ort))
        with phase("nemo_open_jtalk"):
            self.call("open_jtalk_rc_new", [S, Pp], os.fsencode(root / DICT), C.byref(jtalk))
        try:
            opts = self.fn("make_default_initialize_options", [], InitOptions)()
            opts.acceleration_mode = 1  # CPU
            opts.cpu_num_threads = 1
            with phase("nemo_create_synth"):
                self.call("synthesizer_new", [P, P, InitOptions, Pp], ort, jtalk, opts, C.byref(self._synth))
        finally:
            self.fn("open_jtalk_rc_delete", [P], None)(jtalk)
        try:
            with phase("nemo_load_model"):
                self.call("voice_model_file_open", [S, Pp], os.fsencode(root / "model/n0.vvm"), C.byref(model))
                opts = self.fn("make_default_load_voice_model_options", [], ModelOptions)()
                self.call("synthesizer_load_voice_model", [P, P, ModelOptions], self._synth, model, opts)
        except Exception:
            self.fn("synthesizer_delete", [P], None)(self._synth)
            self._synth = P()
            raise
        finally:
            if model:
                self.fn("voice_model_file_delete", [P], None)(model)

    def fn(self, name, args, result=I):
        fn = getattr(self.lib, "voicevox_" + name)
        fn.argtypes = args
        fn.restype = result
        return fn

    def call(self, name, signature, *args):
        code = self.fn(name, signature)(*args)
        if code != 0:
            raise RuntimeError(f"VOICEVOX operation failed: {name} ({code})")

    def render(self, text):
        query_ptr = P()
        self.call("synthesizer_create_audio_query", [P, S, U, Pp], self._synth,
                  text.encode("utf-8"), STYLE_ID, C.byref(query_ptr))
        try:
            query = json.loads(C.string_at(query_ptr))
        finally:
            self.fn("json_free", [P], None)(query_ptr)
        if not query["accent_phrases"]:
            raise InvalidText("no Japanese pronunciation")
        if sum(len(phrase["moras"]) for phrase in query["accent_phrases"]) > 160:
            raise InvalidText("Japanese phrase too long for one recording")
        query.update(speedScale=.82, prePhonemeLength=.1, postPhonemeLength=.15,
                     outputSamplingRate=24000)
        opts = self.fn("make_default_synthesis_options", [], SynthOptions)()
        opts.enable_interrogative_upspeak = True
        n, wav = Z(), P()
        self.call("synthesizer_synthesis", [P, S, U, SynthOptions, C.POINTER(Z), Pp],
                  self._synth, json.dumps(query).encode("utf-8"), STYLE_ID, opts,
                  C.byref(n), C.byref(wav))
        try:
            if n.value > 2_000_000:
                raise InvalidText("Japanese pronunciation too long")
            pcm = read_pcm(C.string_at(wav, n.value))
        finally:
            self.fn("wav_free", [P], None)(wav)
        with phase("mp3_encode"):
            return encode_pcm(pcm, artist="VOICEVOX Nemo")

    def close(self):
        if self._synth:
            self.fn("synthesizer_delete", [P], None)(self._synth)
            self._synth = P()
