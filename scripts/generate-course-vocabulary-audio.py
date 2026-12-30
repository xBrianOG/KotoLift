"""Render independently authored public vocabulary with approved Kokoro Bella .90, no network."""
import pathlib, re, sys, io, wave, subprocess
import numpy as np
import onnxruntime as rt
from kokoro_onnx import Kokoro
root=pathlib.Path(__file__).resolve().parents[1]
options=rt.SessionOptions()
options.intra_op_num_threads=2
options.inter_op_num_threads=1
model=Kokoro.from_session(rt.InferenceSession(sys.argv[1],sess_options=options,providers=["CPUExecutionProvider"]),sys.argv[2])
items=re.findall(r"word\('([a-z-]+)', '([^']+)',", (root/'src/content/courseCatalog.ts').read_text())
items += re.findall(r"^\s*\['([a-z-]+)','([^']+)','/[^']+/',", (root/'src/content/englishCurriculumExpansion.ts').read_text(), re.M)
assert len(items)==80 and len(set(k for k,t in items))==80
out=root/'public/assets/course-pronunciation-v1'
out.mkdir(parents=True,exist_ok=True)
for key,text in items:
    if (out/f"work-{key}.mp3").is_file(): continue
    phonemes=model.tokenizer.phonemize(text,"en-us")
    unsupported=set(phonemes)-set(model.tokenizer.vocab)
    assert not unsupported,(text,unsupported)
    tokens=model.tokenizer.tokenize(phonemes)
    audio=model.sess.run(None,{"input_ids":np.array([[0,*tokens,0]],dtype=np.int64),"style":np.array(model.get_voice_style('af_bella')[len(tokens)-1],dtype=np.float32),"speed":np.array([.90],dtype=np.float32)})[0].squeeze()
    sr=24000
    assert np.isfinite(audio).all() and len(audio)>sr*.25 and np.abs(audio).max()>.02,(text,phonemes)
    buf=io.BytesIO()
    with wave.open(buf,'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes(np.clip(audio*32767,-32768,32767).astype('<i2').tobytes())
    p=out/f'work-{key}.mp3'
    subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-i','pipe:0','-af','loudnorm=I=-18:LRA=9:TP=-2','-ar','24000','-ac','1','-b:a','64k','-metadata','artist=Kokoro v1.0 Bella',str(p)],input=buf.getvalue(),check=True)
    assert p.stat().st_size>2000
    print(key,len(audio)/sr,p.stat().st_size,flush=True)
