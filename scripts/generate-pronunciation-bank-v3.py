"""Generate public lesson speech locally (no paid inference or account data)."""
import argparse, io, json, pathlib, hashlib, subprocess, wave, zipfile, unicodedata, urllib.request, urllib.parse
import numpy as np
import onnxruntime as rt
from kokoro_onnx import Kokoro

root = pathlib.Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--model", required=True, help="Kokoro v1.0 full-precision ONNX export")
parser.add_argument("--voices", required=True, help="Kokoro v1.0 voices.bin")
parser.add_argument("--nemo", default="http://127.0.0.1:51232", help="Local VOICEVOX Nemo engine 0.26.0")
args = parser.parse_args()
assert urllib.parse.urlsplit(args.nemo).hostname in ("127.0.0.1", "localhost"), "Use only local synthesis"
options = rt.SessionOptions()
options.intra_op_num_threads = 2
options.inter_op_num_threads = 1
model = Kokoro.from_session(rt.InferenceSession(args.model, sess_options=options, providers=["CPUExecutionProvider"]), args.voices)
inputs = {i.name:i.type for i in model.sess.get_inputs()}
assert inputs == {"input_ids":"tensor(int64)", "style":"tensor(float)", "speed":"tensor(float)"}, inputs
phrases = json.loads(subprocess.check_output(["node", str(root/"scripts/pronunciation-source.cjs")], cwd=root))
manifest = {}

def normalize(text):
    return unicodedata.normalize("NFKC", text).strip().lower().replace("’","'").rstrip("。.!?！？").strip()

def make_clip(text,lang):
    if lang == "ja":
        def post(path, params, body=b"", headers=None):
            return urllib.request.urlopen(urllib.request.Request(
                args.nemo.rstrip("/") + path + "?" + urllib.parse.urlencode(params),
                data=body, headers=headers or {}), timeout=45).read()
        query = json.loads(post("/audio_query", {"text":text, "speaker":10001}))
        query.update(speedScale=.82, prePhonemeLength=.1, postPhonemeLength=.15, outputSamplingRate=24000)
        wav = post("/synthesis", {"speaker":10001}, json.dumps(query).encode(), {"Content-Type":"application/json"})
        with wave.open(io.BytesIO(wav), "rb") as w:
            assert w.getframerate()==24000 and w.getnchannels()==1 and w.getsampwidth()==2
            duration=w.getnframes()/24000
            samples=np.frombuffer(w.readframes(w.getnframes()),dtype="<i2")
        assert .25<duration<20 and np.abs(samples.astype(np.int32)).max()>600, (text,duration)
        mp3=subprocess.run(["ffmpeg","-hide_banner","-loglevel","error","-i","pipe:0","-af","loudnorm=I=-18:LRA=9:TP=-2","-ar","24000","-ac","1","-b:a","64k","-metadata","artist=VOICEVOX Nemo","-f","mp3","pipe:1"],input=wav,stdout=subprocess.PIPE,check=True).stdout
        return mp3,duration,"VOICEVOX Nemo Male 1"
    voice = "af_bella"
    speed = .90
    phonemes = model.tokenizer.phonemize(text.replace("’","'"),"en-us")
    unsupported = set(phonemes)-set(model.tokenizer.vocab)
    if unsupported:
        raise ValueError(f"{lang}: unsupported phonemes {unsupported!r}: {text!r} -> {phonemes!r}")
    tokens = model.tokenizer.tokenize(phonemes)
    assert 0<len(tokens)<510,(text,phonemes)
    style = model.get_voice_style(voice)[len(tokens)-1]
    audio = model.sess.run(None, {
        "input_ids":np.array([[0,*tokens,0]],dtype=np.int64),
        "style":np.array(style,dtype=np.float32),
        "speed":np.array([speed],dtype=np.float32),
    })[0].squeeze()
    sr = 24000
    assert np.isfinite(audio).all() and len(audio)>sr*.25 and np.abs(audio).max()>.02,(text,phonemes)
    assert len(audio)<sr*20,(text,phonemes,len(audio))
    buf=io.BytesIO()
    with wave.open(buf,"wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes(np.clip(audio*32767,-32768,32767).astype("<i2").tobytes())
    return subprocess.run(["ffmpeg","-hide_banner","-loglevel","error","-i","pipe:0","-af","loudnorm=I=-18:LRA=9:TP=-2","-ar","24000","-ac","1","-b:a","64k","-f","mp3","pipe:1"],input=buf.getvalue(),stdout=subprocess.PIPE,check=True).stdout, len(audio)/sr, phonemes

for lang,texts in phrases.items():
    out = root/"public/assets"/f"pronunciation-{lang}-v3.zip"
    mapping={}
    with zipfile.ZipFile(out,"w",zipfile.ZIP_STORED) as z:
        for i,text in enumerate(texts):
            norm=normalize(text)
            if norm in mapping: continue
            name=hashlib.sha256(norm.encode()).hexdigest()[:20]+".mp3"
            mp3,duration,phonemes=make_clip(text,lang)
            assert len(mp3)>2000
            z.writestr(name,mp3); mapping[norm]=name
            print(f"{lang} {i+1}/{len(texts)} {duration:.2f}s {text} | {phonemes}",flush=True)
    manifest[lang]=mapping
    print(lang,len(mapping),out.stat().st_size,flush=True)
assert manifest==json.loads((root/"src/content/pronunciationBankIndex.json").read_text()),"Catalogue changed unexpectedly"
with zipfile.ZipFile(root/"public/assets/pronunciation-ja-v3.zip") as archive:
    (root/"public/assets/pronunciation-mottainai-v3.mp3").write_bytes(archive.read(manifest["ja"]["もったいない"]))
