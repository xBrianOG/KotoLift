"""Render independently authored public vocabulary and announcements with Kokoro Bella."""
import pathlib, json, sys, io, wave, subprocess, hashlib, zipfile
import numpy as np
import onnxruntime as rt
from kokoro_onnx import Kokoro
root=pathlib.Path(__file__).resolve().parents[1]
options=rt.SessionOptions()
options.intra_op_num_threads=2
options.inter_op_num_threads=1
model=Kokoro.from_session(rt.InferenceSession(sys.argv[1],sess_options=options,providers=["CPUExecutionProvider"]),sys.argv[2])
items=json.loads((root/'src/content/englishWave2AudioEntries.json').read_text())
assert len(items)==130 and len({row['file'] for row in items})==130
out=root/'public/assets/course-pronunciation-v1';out.mkdir(parents=True,exist_ok=True)
for row in items:
    key,text=row['file'],row['text'];p=out/key
    if p.exists():continue
    phonemes=model.tokenizer.phonemize(text,"en-us")
    unsupported=set(phonemes)-set(model.tokenizer.vocab)
    assert not unsupported,(text,unsupported)
    tokens=model.tokenizer.tokenize(phonemes)
    assert 0<len(tokens)<510,(key,len(tokens))
    audio=model.sess.run(None,{"input_ids":np.array([[0,*tokens,0]],dtype=np.int64),"style":np.array(model.get_voice_style('af_bella')[len(tokens)-1],dtype=np.float32),"speed":np.array([.90],dtype=np.float32)})[0].squeeze()
    sr=24000
    assert np.isfinite(audio).all() and len(audio)>sr*.25 and np.abs(audio).max()>.02,(text,phonemes)
    buf=io.BytesIO()
    with wave.open(buf,'wb') as w:
        w.setnchannels(1);w.setsampwidth(2);w.setframerate(sr)
        w.writeframes(np.clip(audio*32767,-32768,32767).astype('<i2').tobytes())
    subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-i','pipe:0','-af','loudnorm=I=-18:LRA=9:TP=-2','-ar','24000','-ac','1','-b:a','64k','-metadata','artist=Kokoro v1.0 Bella',str(p)],input=buf.getvalue(),check=True)
    assert p.stat().st_size>2000
    print(key,len(audio)/sr,p.stat().st_size,flush=True)
# Group in stable ID order into size-bounded deterministic ZIP archives.
# MIME/decoder probe of all authored recordings occurs separately in QA.
groups=[];current=[];size=0
for row in sorted(items,key=lambda row:row['file']):
    file=row['file'];data=(out/file).read_bytes();assert data[:3]==b'ID3'
    if current and size+len(data)>660*1024:groups.append(current);current=[];size=0
    current.append((file,data));size+=len(data)
if current:groups.append(current)
manifest={}
for i,group in enumerate(groups,1):
    name=f'course-en-wave2-{i}.zip';entries={}
    with zipfile.ZipFile(root/'public/assets'/name,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
        for file,data in group:
            info=zipfile.ZipInfo(file,date_time=(1980,1,1,0,0,0));info.compress_type=zipfile.ZIP_DEFLATED;info.external_attr=0o100644<<16
            z.writestr(info,data,compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
            entries[file]=hashlib.sha256(data).hexdigest()
    assert (root/'public/assets'/name).stat().st_size<=750*1024
    manifest[name]=entries
(root/'src/content/englishWave2AudioPacks.json').write_text(json.dumps(manifest,indent=2)+'\n')
