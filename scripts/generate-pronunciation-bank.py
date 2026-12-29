import argparse, json, pathlib, hashlib, subprocess, wave, io, zipfile, unicodedata, numpy as np
import pyopenjtalk
from piper.voice import PiperVoice
from piper.config import SynthesisConfig
root=pathlib.Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser(description="Generate the public English/Japanese pronunciation catalogue locally.")
parser.add_argument("--english-model",required=True,help="Path to Piper en_US-ljspeech-medium.onnx with adjacent .onnx.json")
args=parser.parse_args()
phrases=json.loads(subprocess.check_output(["node",str(root/"scripts/pronunciation-source.cjs")],cwd=root))
voice=PiperVoice.load(args.english_model)
(root/"public/assets").mkdir(parents=True,exist_ok=True)
def key(text):
  return unicodedata.normalize('NFKC', text).strip().lower().replace('’',"'").rstrip('。.!?！？').strip()
manifest={}
for lang, texts in phrases.items():
  out=root/'public/assets'/f'pronunciation-{lang}-v1.zip'
  mapping={}
  with zipfile.ZipFile(out,'w',zipfile.ZIP_STORED) as z:
    for text in texts:
      norm=key(text)
      if norm in mapping: continue
      name=hashlib.sha256(norm.encode()).hexdigest()[:20]+'.mp3'
      buf=io.BytesIO()
      if lang=='ja':
        samples,sr=pyopenjtalk.tts(text,speed=0.93)
        with wave.open(buf,'wb') as wav:
          wav.setnchannels(1);wav.setsampwidth(2);wav.setframerate(sr)
          wav.writeframes(np.clip(samples,-32768,32767).astype('<i2').tobytes())
      else:
        with wave.open(buf,'wb') as wav:
          voice.synthesize_wav(text.replace('’', "'"),wav,syn_config=SynthesisConfig(length_scale=1.04))
      mp3=subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-i','pipe:0','-af','loudnorm=I=-18:LRA=9:TP=-2','-ar','24000','-ac','1','-b:a','40k','-f','mp3','pipe:1'],input=buf.getvalue(),stdout=subprocess.PIPE,check=True).stdout
      assert len(mp3)>2000,(lang,text,len(mp3))
      z.writestr(name,mp3)
      mapping[norm]=name
  print(lang,len(mapping),out.stat().st_size,flush=True)
  manifest[lang]=mapping
(root/'src/content/pronunciationBankIndex.json').write_text(json.dumps(manifest,ensure_ascii=False,separators=(',',':'))+'\n')

with zipfile.ZipFile(root/'public/assets/pronunciation-ja-v1.zip') as archive:
  (root/'public/assets/pronunciation-mottainai-v1.mp3').write_bytes(archive.read(manifest['ja']['もったいない']))
