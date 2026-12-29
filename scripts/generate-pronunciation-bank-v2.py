"""Generate public lesson speech locally (no paid inference or account data)."""
import argparse, io, json, pathlib, hashlib, subprocess, wave, zipfile, unicodedata
import numpy as np
import onnxruntime as rt
import unidic, unidic_lite
from kokoro_onnx import Kokoro
from misaki.ja import JAG2P

root = pathlib.Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--model", required=True, help="Kokoro v1.0 full-precision ONNX export")
parser.add_argument("--voices", required=True, help="Kokoro v1.0 voices.bin")
args = parser.parse_args()
# Misaki's official Japanese frontend uses Cutlet and MeCab. Point to a local
# pinned dictionary instead of downloading or requesting anything at runtime.
unidic.DICDIR = unidic_lite.DICDIR
ja_g2p = JAG2P()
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
    voice = "jf_alpha" if lang=="ja" else "af_heart"
    # Direct, typed ONNX inference avoids older wrappers truncating a fractional
    # speed to an integer. Keep the naturally spoken reference slightly slower.
    speed = .83 if lang=="ja" else .85
    phonemes = ja_g2p(text)[0] if lang=="ja" else model.tokenizer.phonemize(text.replace("’","'"),"en-us")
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
    out = root/"public/assets"/f"pronunciation-{lang}-v2.zip"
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
with zipfile.ZipFile(root/"public/assets/pronunciation-ja-v2.zip") as archive:
    (root/"public/assets/pronunciation-mottainai-v2.mp3").write_bytes(archive.read(manifest["ja"]["もったいない"]))
